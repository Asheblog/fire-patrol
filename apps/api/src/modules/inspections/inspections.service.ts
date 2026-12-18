import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { IssueSeverity, Prisma } from '@prisma/client';
import { inspectionSubmitSchema, parseQrPayload, type InspectionSubmitInput } from '@fire-patrol/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUserPayload, buildFactoryWhere, canAccessFactory } from '../../common/utils/factory-scope';

export interface ChecklistEvaluation {
  hasAbnormal: boolean;
  abnormalItems: string[];
}

/**
 * 依据提交的检查项结果与数值阈值重新核验是否存在异常项
 */
export function evaluateChecklist(
  items: Array<{ itemName: string; result: 'NORMAL' | 'ABNORMAL'; note?: string; numericValue?: number }>,
): ChecklistEvaluation {
  const abnormalItems: string[] = [];
  for (const item of items) {
    let abnormal = item.result === 'ABNORMAL';
    if (!abnormal && typeof item.numericValue === 'number') {
      const name = item.itemName;
      if ((name.includes('0.9') || name.includes('压力')) && (item.numericValue < 0.9 || item.numericValue > 1.4)) {
        abnormal = true;
      } else if (name.includes('30') && item.numericValue < 30) {
        abnormal = true;
      } else if (name.includes('0.25') && item.numericValue < 0.25) {
        abnormal = true;
      }
    }
    if (abnormal) abnormalItems.push(item.itemName);
  }
  return { hasAbnormal: abnormalItems.length > 0, abnormalItems };
}

export function computeFraudFlags(geoMeta?: InspectionSubmitInput['geoMeta']): string[] {
  const flags: string[] = [];
  if (!geoMeta) {
    flags.push('NO_GEO_EVIDENCE');
    return flags;
  }
  if (typeof geoMeta.distanceMeters === 'number' && geoMeta.distanceMeters > 200) {
    flags.push(`OUT_OF_GEOFENCE_${Math.round(geoMeta.distanceMeters)}M`);
  }
  return flags;
}

@Injectable()
export class InspectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async submit(user: AuthUserPayload, rawInput: unknown) {
    const input = inspectionSubmitSchema.parse(rawInput);
    const code = parseQrPayload(input.equipmentCode);

    // 幂等处理：离线队列重传
    if (input.clientSubmissionId) {
      const existing = await this.prisma.inspectionLog.findUnique({
        where: { clientSubmissionId: input.clientSubmissionId },
        include: { issue: true, equipment: true },
      });
      if (existing) {
        return { id: existing.id, duplicate: true, overallResult: existing.overallResult, issue: existing.issue };
      }
    }

    const equipment = await this.prisma.equipment.findUnique({
      where: { code },
      include: { equipmentType: true, factory: true },
    });
    if (!equipment) throw new NotFoundException(`未找到编号为 ${code} 的消防器材`);
    if (!canAccessFactory(user, equipment.factoryId)) {
      throw new ForbiddenException('该器材不在您所属厂区范围内');
    }

    const evaluation = evaluateChecklist(input.checklistResults);
    const overallResult = input.overallResult === 'ABNORMAL' || evaluation.hasAbnormal ? 'ABNORMAL' : 'NORMAL';
    const fraudFlags = computeFraudFlags(input.geoMeta);

    const openTask = await this.prisma.inspectionTask.findFirst({
      where: {
        equipmentId: equipment.id,
        status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
      },
      orderBy: { dueAt: 'asc' },
    });

    const createdLog = await this.prisma.inspectionLog.create({
      data: {
        equipmentId: equipment.id,
        taskId: openTask?.id ?? null,
        inspectorId: user.sub,
        overallResult,
        inspectionImageUrls: input.inspectionImageUrls,
        checklistResults: input.checklistResults as unknown as Prisma.InputJsonValue,
        description: input.description || null,
        source: input.source,
        geoMeta: (input.geoMeta ?? undefined) as Prisma.InputJsonValue | undefined,
        fraudFlags: fraudFlags.length ? (fraudFlags as unknown as Prisma.InputJsonValue) : undefined,
        clientSubmissionId: input.clientSubmissionId || null,
      },
    });

    // 同步更新器材状态与任务状态
    const newStatus = overallResult === 'ABNORMAL' ? 'ABNORMAL' : 'NORMAL';
    await this.prisma.equipment.update({
      where: { id: equipment.id },
      data: { lastInspectedAt: new Date(), status: newStatus },
    });
    if (openTask) {
      await this.prisma.inspectionTask.update({
        where: { id: openTask.id },
        data: { status: 'COMPLETED', completedAt: new Date() },
      });
    }

    let issue = null;
    if (overallResult === 'ABNORMAL') {
      const now = new Date();
      const ticketNo = `ISS-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(createdLog.id).padStart(4, '0')}`;
      const severity: IssueSeverity = input.severity || 'HIGH';
      const slaHours = severity === 'CRITICAL' ? 12 : severity === 'HIGH' ? 24 : 72;
      const photos = input.issueImageUrls.length > 0 ? input.issueImageUrls : input.inspectionImageUrls;

      issue = await this.prisma.issue.create({
        data: {
          ticketNo,
          equipmentId: equipment.id,
          inspectionId: createdLog.id,
          title: `${equipment.equipmentType.name}异常 (${equipment.code})`,
          description: input.description || `点检异常项：${evaluation.abnormalItems.join('；') || '人工标记异常'}`,
          severity,
          status: 'PENDING',
          source: input.source === 'MINIPROGRAM' ? 'MINIPROGRAM' : 'H5',
          issuePhotos: photos,
          reporterId: user.sub,
          reporterName: user.fullName,
          slaDueAt: new Date(now.getTime() + slaHours * 3600 * 1000),
          activities: {
            create: {
              action: 'REPORTED',
              operatorId: user.sub,
              operatorName: user.fullName,
              toStatus: 'PENDING',
              note: `现场点检发现 ${evaluation.abnormalItems.length || 1} 项异常，自动生成隐患单`,
            },
          },
        },
      });

      await this.notifications.dispatchWebhook({
        title: `新隐患上报 · ${ticketNo}`,
        markdown: `器材：**${equipment.code}** (${equipment.name})\n位置：${equipment.locationText}\n等级：**${severity}**\n描述：${issue.description}`,
      });
    }

    return {
      id: createdLog.id,
      duplicate: false,
      overallResult,
      abnormalItems: evaluation.abnormalItems,
      fraudFlags,
      issue,
    };
  }

  async batchSync(user: AuthUserPayload, items: unknown[]) {
    if (!Array.isArray(items)) throw new BadRequestException('批量同步数据必须为数组');
    const results = [];
    for (const item of items) {
      try {
        const r = await this.submit(user, item);
        results.push({ ok: true, id: r.id, duplicate: r.duplicate, overallResult: r.overallResult });
      } catch (err) {
        results.push({ ok: false, error: (err as Error).message });
      }
    }
    return { synced: results.filter((r) => r.ok).length, failed: results.filter((r) => !r.ok).length, results };
  }

  async list(user: AuthUserPayload, query: { factoryId?: number; result?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
    const scope = buildFactoryWhere(user);
    const where: Prisma.InspectionLogWhereInput = {
      ...(query.factoryId ? { equipment: { factoryId: query.factoryId } } : Object.keys(scope).length ? { equipment: scope } : {}),
      ...(query.result ? { overallResult: query.result as never } : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.inspectionLog.count({ where }),
      this.prisma.inspectionLog.findMany({
        where,
        orderBy: { inspectionTime: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          equipment: { include: { equipmentType: true, factory: true } },
          inspector: { select: { id: true, fullName: true, username: true } },
          issue: true,
        },
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async getOne(user: AuthUserPayload, id: number) {
    const log = await this.prisma.inspectionLog.findUnique({
      where: { id },
      include: {
        equipment: { include: { equipmentType: true, factory: true } },
        inspector: { select: { id: true, fullName: true, username: true } },
        issue: { include: { activities: { orderBy: { createdAt: 'desc' } } } },
      },
    });
    if (!log) throw new NotFoundException('点检记录不存在');
    if (!canAccessFactory(user, log.equipment.factoryId)) throw new ForbiddenException('无权查看该记录');
    return log;
  }
}
