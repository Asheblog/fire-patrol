import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomBytes } from 'crypto';
import { issueAuditSchema, issueRectifySchema, publicReportSchema } from '@fire-patrol/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUserPayload, canAccessFactory, resolveScopedFactoryIds } from '../../common/utils/factory-scope';

@Injectable()
export class IssuesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(user: AuthUserPayload, query: { status?: string; factoryId?: number; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
    const factoryIds = resolveScopedFactoryIds(user, query.factoryId);
    const where: Prisma.IssueWhereInput = {
      ...(query.status ? { status: query.status as never } : {}),
      ...(factoryIds ? { equipment: { factoryId: { in: factoryIds } } } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.issue.count({ where }),
      this.prisma.issue.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          equipment: { include: { equipmentType: true, factory: true } },
          reporter: { select: { id: true, fullName: true } },
          handler: { select: { id: true, fullName: true } },
          auditor: { select: { id: true, fullName: true } },
        },
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async getOne(user: AuthUserPayload, id: number) {
    const issue = await this.prisma.issue.findUnique({
      where: { id },
      include: {
        equipment: { include: { equipmentType: true, factory: true } },
        reporter: { select: { id: true, fullName: true } },
        handler: { select: { id: true, fullName: true } },
        auditor: { select: { id: true, fullName: true } },
        activities: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!issue) throw new NotFoundException('隐患单不存在');
    if (!canAccessFactory(user, issue.equipment.factoryId)) throw new ForbiddenException('无权查看该隐患单');
    return issue;
  }

  async quickCreate(user: AuthUserPayload, body: { equipmentCode: string; description: string; severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; issuePhotos?: string[] }) {
    if (!body?.equipmentCode || !body?.description) throw new BadRequestException('器材编号与隐患描述必填');
    const equipment = await this.prisma.equipment.findUnique({ where: { code: body.equipmentCode.trim() } });
    if (!equipment) throw new NotFoundException('器材不存在');
    if (!canAccessFactory(user, equipment.factoryId)) throw new ForbiddenException('无权操作该器材');
    const now = new Date();
    const ticketNo = `ISS-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${randomBytes(4).toString('hex').toUpperCase()}`;
    return this.prisma.issue.create({
      data: {
        ticketNo,
        equipmentId: equipment.id,
        title: `${equipment.name}人工上报隐患`,
        description: body.description.trim(),
        severity: body.severity || 'MEDIUM',
        status: 'PENDING',
        source: 'WEB_MANUAL',
        issuePhotos: body.issuePhotos || [],
        reporterId: user.sub,
        reporterName: user.fullName,
        slaDueAt: new Date(now.getTime() + 48 * 3600 * 1000),
        activities: {
          create: { action: 'REPORTED', operatorId: user.sub, operatorName: user.fullName, toStatus: 'PENDING', note: body.description.trim() },
        },
      },
    });
  }

  /**
   * 公众/员工免登录隐患随手拍入口
   */
  async publicReport(rawInput: unknown) {
    const input = publicReportSchema.parse(rawInput);
    let factoryId = input.factoryId;
    if (input.factoryCode) {
      const matched = await this.prisma.factory.findFirst({
        where: { code: input.factoryCode.toUpperCase(), isActive: true },
        select: { id: true },
      });
      if (!matched) throw new BadRequestException('指定厂区不存在或已停用');
      if (factoryId && factoryId !== matched.id) throw new BadRequestException('厂区编号与厂区 ID 不一致');
      factoryId = matched.id;
    }
    if (factoryId) {
      const exists = await this.prisma.factory.findFirst({ where: { id: factoryId, isActive: true }, select: { id: true } });
      if (!exists) throw new BadRequestException('指定厂区不存在或已停用');
    } else {
      const activeFactories = await this.prisma.factory.findMany({ where: { isActive: true }, select: { id: true }, take: 2 });
      if (activeFactories.length !== 1) {
        throw new BadRequestException('存在多个厂区，请先选择所属厂区');
      }
      factoryId = activeFactories[0].id;
    }
    const equipment = await this.prisma.equipment.findFirst({
      where: { factoryId, factory: { isActive: true } },
      orderBy: { id: 'asc' },
    });
    if (!equipment) throw new BadRequestException('该厂区尚未登记器材台账，请联系管理员初始化');
    const now = new Date();
    const ticketNo = `PUB-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${randomBytes(4).toString('hex').toUpperCase()}`;
    const issue = await this.prisma.issue.create({
      data: {
        ticketNo,
        equipmentId: equipment.id,
        title: `全员隐患随手拍 · ${input.locationText}`,
        description: input.description,
        severity: 'MEDIUM',
        status: 'PENDING',
        source: 'PUBLIC_REPORT',
        issuePhotos: input.imageUrls || [],
        reporterName: input.reporterName || '匿名员工/访客',
        reporterPhone: input.reporterPhone || null,
        slaDueAt: new Date(now.getTime() + 48 * 3600 * 1000),
        activities: {
          create: {
            action: 'PUBLIC_REPORTED',
            operatorName: input.reporterName || '匿名上报人',
            toStatus: 'PENDING',
            note: `位置：${input.locationText} · ${input.description}`,
          },
        },
      },
    });
    await this.notifications.dispatchWebhook({
      title: `全员隐患随手拍 · ${ticketNo}`,
      markdown: `位置：**${input.locationText}**\n描述：${input.description}`,
    });
    return { ticketNo: issue.ticketNo, status: issue.status, message: '感谢您的上报，安全管理员将尽快核实处理' };
  }

  async startRectify(user: AuthUserPayload, id: number) {
    const issue = await this.findOneChecked(user, id);
    if (issue.status !== 'PENDING' && issue.status !== 'REJECTED') {
      throw new BadRequestException('当前隐患状态无法接单整改');
    }
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.issue.updateMany({
        where: { id, status: { in: ['PENDING', 'REJECTED'] } },
        data: { status: 'IN_PROGRESS', handlerId: user.sub },
      });
      if (changed.count === 0) throw new BadRequestException('隐患状态已变化，请刷新后重试');
      await tx.issueActivity.create({
        data: { issueId: id, action: 'RECTIFY_STARTED', operatorId: user.sub, operatorName: user.fullName, fromStatus: issue.status, toStatus: 'IN_PROGRESS', note: '已接单开始整改' },
      });
      return tx.issue.findUniqueOrThrow({ where: { id }, include: { activities: { orderBy: { createdAt: 'asc' } } } });
    });
  }

  async rectify(user: AuthUserPayload, id: number, rawInput: unknown) {
    const input = issueRectifySchema.parse(rawInput);
    const issue = await this.findOneChecked(user, id);
    if (!['PENDING', 'IN_PROGRESS', 'REJECTED'].includes(issue.status)) {
      throw new BadRequestException('当前隐患状态无法提交整改');
    }
    return this.prisma.$transaction(async (tx) => {
      const changed = await tx.issue.updateMany({
        where: { id, status: { in: ['PENDING', 'IN_PROGRESS', 'REJECTED'] } },
        data: {
          status: 'PENDING_AUDIT',
          handlerId: issue.handlerId ?? user.sub,
          handledAt: new Date(),
          solution: input.solution,
          fixedPhotos: input.fixedImageUrls,
        },
      });
      if (changed.count === 0) throw new BadRequestException('隐患状态已变化，请刷新后重试');
      await tx.issueActivity.create({
        data: { issueId: id, action: 'RECTIFIED', operatorId: user.sub, operatorName: user.fullName, fromStatus: issue.status, toStatus: 'PENDING_AUDIT', note: input.solution },
      });
      return tx.issue.findUniqueOrThrow({ where: { id }, include: { activities: { orderBy: { createdAt: 'asc' } } } });
    });
  }

  async audit(user: AuthUserPayload, id: number, rawInput: unknown) {
    const input = issueAuditSchema.parse(rawInput);
    const issue = await this.findOneChecked(user, id);
    if (issue.status !== 'PENDING_AUDIT') {
      throw new BadRequestException('仅待复核状态的隐患可执行审核');
    }
    const nextStatus = input.approved ? 'CLOSED' : 'REJECTED';
    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.issue.updateMany({
        where: { id, status: 'PENDING_AUDIT' },
        data: { status: nextStatus, auditorId: user.sub, auditedAt: new Date(), auditNote: input.auditNote || null },
      });
      if (changed.count === 0) throw new BadRequestException('隐患状态已变化，请刷新后重试');
      await tx.issueActivity.create({
        data: {
          issueId: id,
          action: input.approved ? 'AUDIT_APPROVED' : 'AUDIT_REJECTED',
          operatorId: user.sub,
          operatorName: user.fullName,
          fromStatus: 'PENDING_AUDIT',
          toStatus: nextStatus,
          note: input.auditNote || (input.approved ? '复核通过，隐患归档关闭' : '复核驳回，退回整改'),
        },
      });
      if (input.approved) {
        const otherOpen = await tx.issue.count({
          where: { equipmentId: issue.equipmentId, status: { in: ['PENDING', 'IN_PROGRESS', 'PENDING_AUDIT'] }, id: { not: issue.id } },
        });
        if (otherOpen === 0) {
          await tx.equipment.update({ where: { id: issue.equipmentId }, data: { status: 'NORMAL' } });
        }
      }
      return tx.issue.findUniqueOrThrow({ where: { id }, include: { activities: { orderBy: { createdAt: 'asc' } } } });
    });
    await this.notifications.dispatchWebhook({
      title: `隐患复核${input.approved ? '通过' : '驳回'} · ${issue.ticketNo}`,
      markdown: `审核人：${user.fullName}\n意见：${input.auditNote || (input.approved ? '已关闭' : '需重新整改')}`,
    });
    return updated;
  }

  private async findOneChecked(user: AuthUserPayload, id: number) {
    const issue = await this.prisma.issue.findUnique({ where: { id }, include: { equipment: true } });
    if (!issue) throw new NotFoundException('隐患单不存在');
    if (!canAccessFactory(user, issue.equipment.factoryId)) throw new ForbiddenException('无权操作该隐患单');
    return issue;
  }
}
