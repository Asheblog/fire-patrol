import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { IssueSeverity, Prisma } from '@prisma/client';
import { inspectionSubmitSchema, parseQrPayload, type InspectionSubmitInput } from '@fire-patrol/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUserPayload, canAccessFactory, resolveScopedFactoryIds } from '../../common/utils/factory-scope';

export interface ChecklistEvaluation {
  hasAbnormal: boolean;
  abnormalItems: string[];
}

/**
 * 依据提交的检查项结果与数值阈值重新核验是否存在异常项
 */
export function evaluateChecklist(
  items: Array<{ itemName: string; result: 'NORMAL' | 'ABNORMAL'; note?: string; numericValue?: number; minValue?: number | null; maxValue?: number | null }>,
): ChecklistEvaluation {
  const abnormalItems: string[] = [];
  for (const item of items) {
    let abnormal = item.result === 'ABNORMAL';
    if (!abnormal && typeof item.numericValue === 'number') {
      if (typeof item.minValue === 'number' && item.numericValue < item.minValue) abnormal = true;
      if (typeof item.maxValue === 'number' && item.numericValue > item.maxValue) abnormal = true;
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
        if (existing.inspectorId !== user.sub) throw new ForbiddenException('该离线提交标识不属于当前用户');
        return { id: existing.id, duplicate: true, overallResult: existing.overallResult, issue: existing.issue };
      }
    }

    const equipment = await this.prisma.equipment.findUnique({
      where: { code },
      include: {
        equipmentType: { include: { checklistTemplates: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } } },
        factory: true,
      },
    });
    if (!equipment) throw new NotFoundException(`未找到编号为 ${code} 的消防器材`);
    if (!canAccessFactory(user, equipment.factoryId)) {
      throw new ForbiddenException('该器材不在您所属厂区范围内');
    }

    const templates = equipment.equipmentType.checklistTemplates;
    const templateById = new Map(templates.map((t) => [t.id, t]));
    const resolvedItems = input.checklistResults.map((item) => {
      if (templates.length === 0) {
        if (item.templateId !== undefined) throw new BadRequestException('该器材类型未配置检查模板');
        return { ...item, minValue: null, maxValue: null };
      }
      if (item.templateId === undefined) {
        throw new BadRequestException(`检查项「${item.itemName}」缺少有效模板标识`);
      }
      const template = templateById.get(item.templateId);
      if (!template || !template.isActive || template.typeId !== equipment.typeId) {
        throw new BadRequestException(`检查项「${item.itemName}」不属于当前器材模板`);
      }
      if (template.inputType === 'NUMBER' && typeof item.numericValue !== 'number') {
        throw new BadRequestException(`检查项「${template.itemName}」必须填写实测数值`);
      }
      if (template.inputType === 'PASS_FAIL' && typeof item.numericValue === 'number') {
        throw new BadRequestException(`检查项「${template.itemName}」不接受数值`);
      }
      return { ...item, itemName: template.itemName, minValue: template.minValue, maxValue: template.maxValue };
    });
    const evaluation = evaluateChecklist(resolvedItems);
    const overallResult = input.overallResult === 'ABNORMAL' || evaluation.hasAbnormal ? 'ABNORMAL' : 'NORMAL';
    const fraudFlags = computeFraudFlags(input.geoMeta);

    let issue = null;
    let createdLog: { id: number };
    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const openTask = await tx.inspectionTask.findFirst({
          where: { equipmentId: equipment.id, status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] } },
          orderBy: { dueAt: 'asc' },
        });
        const log = await tx.inspectionLog.create({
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
        const newStatus = overallResult === 'ABNORMAL' ? 'ABNORMAL' : 'NORMAL';
        await tx.equipment.update({
          where: { id: equipment.id },
          data: { lastInspectedAt: new Date(), status: newStatus },
        });
        if (openTask) {
          await tx.inspectionTask.update({
            where: { id: openTask.id },
            data: { status: 'COMPLETED', completedAt: new Date() },
          });
        }
        let createdIssue = null;
        if (overallResult === 'ABNORMAL') {
          const now = new Date();
          const ticketNo = `ISS-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(log.id).padStart(4, '0')}`;
          const severity: IssueSeverity = input.severity || 'HIGH';
          const slaHours = severity === 'CRITICAL' ? 12 : severity === 'HIGH' ? 24 : 72;
          const photos = input.issueImageUrls.length > 0 ? input.issueImageUrls : input.inspectionImageUrls;
          createdIssue = await tx.issue.create({
            data: {
              ticketNo,
              equipmentId: equipment.id,
              inspectionId: log.id,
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
        }
        return { log, createdIssue };
      });
      createdLog = result.log;
      issue = result.createdIssue;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002' && input.clientSubmissionId) {
        const existing = await this.findExistingSubmission(user, input.clientSubmissionId, equipment.factoryId);
        if (existing) return existing;
      }
      throw err;
    }
    if (issue) {
      await this.notifications.dispatchWebhook({
        title: `新隐患上报 · ${issue.ticketNo}`,
        markdown: `器材：**${equipment.code}** (${equipment.name})\n位置：${equipment.locationText}\n等级：**${issue.severity}**\n描述：${issue.description}`,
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

  private async findExistingSubmission(user: AuthUserPayload, clientSubmissionId: string, factoryId: number) {
    const existing = await this.prisma.inspectionLog.findUnique({
      where: { clientSubmissionId },
      include: { issue: true, equipment: true },
    });
    if (!existing) return null;
    if (existing.equipment.factoryId !== factoryId || existing.inspectorId !== user.sub) {
      throw new ForbiddenException('该离线提交标识不属于当前用户或厂区');
    }
    return { id: existing.id, duplicate: true, overallResult: existing.overallResult, issue: existing.issue };
  }

  async list(user: AuthUserPayload, query: { factoryId?: number; result?: string; page?: number; pageSize?: number }) {
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
    const factoryIds = resolveScopedFactoryIds(user, query.factoryId);
    const where: Prisma.InspectionLogWhereInput = {
      ...(factoryIds ? { equipment: { factoryId: { in: factoryIds } } } : {}),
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
