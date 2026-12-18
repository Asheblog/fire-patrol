import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { planCreateSchema } from '@fire-patrol/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { AuthUserPayload, buildFactoryWhere, canAccessFactory } from '../../common/utils/factory-scope';

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(user: AuthUserPayload) {
    const where = user.role === 'SUPER_ADMIN' ? {} : { OR: [{ factoryId: { in: user.factoryIds.length ? user.factoryIds : [-1] } }, { factoryId: null }] };
    const plans = await this.prisma.inspectionPlan.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        factory: { select: { id: true, name: true, code: true } },
        _count: { select: { tasks: true } },
      },
    });
    const result = [];
    for (const p of plans) {
      const [total, completed] = await Promise.all([
        this.prisma.inspectionTask.count({ where: { planId: p.id } }),
        this.prisma.inspectionTask.count({ where: { planId: p.id, status: 'COMPLETED' } }),
      ]);
      const pct = total > 0 ? Math.round((completed / total) * 1000) / 10 : 0;
      result.push({ ...p, totalTasks: total, completedTasks: completed, completionRate: pct });
    }
    return result;
  }

  async create(user: AuthUserPayload, rawInput: unknown) {
    const input = planCreateSchema.parse(rawInput);
    if (input.factoryId && !canAccessFactory(user, input.factoryId)) {
      throw new ForbiddenException('无权为该厂区创建巡检计划');
    }
    return this.prisma.inspectionPlan.create({
      data: {
        name: input.name,
        description: input.description || null,
        factoryId: input.factoryId ?? null,
        cycleType: input.cycleType,
        scheduleText: input.scheduleText,
        assigneeId: input.assigneeId ?? null,
        notifyEnabled: input.notifyEnabled,
      },
    });
  }

  async update(id: number, body: Record<string, unknown>) {
    const existing = await this.prisma.inspectionPlan.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('巡检计划不存在');
    return this.prisma.inspectionPlan.update({
      where: { id },
      data: {
        name: body.name !== undefined ? String(body.name) : undefined,
        scheduleText: body.scheduleText !== undefined ? String(body.scheduleText) : undefined,
        notifyEnabled: body.notifyEnabled !== undefined ? Boolean(body.notifyEnabled) : undefined,
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : undefined,
      },
    });
  }

  async generateTasks(user: AuthUserPayload, planId: number) {
    const plan = await this.prisma.inspectionPlan.findUnique({ where: { id: planId } });
    if (!plan) throw new NotFoundException('巡检计划不存在');
    const equipments = await this.prisma.equipment.findMany({
      where: {
        status: { not: 'SCRAPPED' },
        ...(plan.factoryId ? { factoryId: plan.factoryId } : buildFactoryWhere(user)),
      },
    });
    if (equipments.length === 0) throw new BadRequestException('当前计划范围内暂无可用器材');

    const now = new Date();
    const periodKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const dueAt = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
    let created = 0;

    for (const eq of equipments) {
      const existing = await this.prisma.inspectionTask.findUnique({
        where: { planId_equipmentId_periodKey: { planId: plan.id, equipmentId: eq.id, periodKey } },
      });
      if (existing) continue;
      await this.prisma.inspectionTask.create({
        data: {
          planId: plan.id,
          equipmentId: eq.id,
          factoryId: eq.factoryId,
          assigneeId: plan.assigneeId,
          dueAt,
          periodKey,
        },
      });
      created++;
    }
    await this.prisma.inspectionPlan.update({ where: { id: plan.id }, data: { lastRunAt: new Date() } });
    return { planId: plan.id, periodKey, created, totalEquipments: equipments.length };
  }

  async myTasks(user: AuthUserPayload, factoryId?: number) {
    const whereFactory = buildFactoryWhere(user);
    const tasks = await this.prisma.inspectionTask.findMany({
      where: {
        status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
        ...(factoryId ? { factoryId } : whereFactory),
        ...(user.role === 'SUPER_ADMIN' ? {} : { OR: [{ assigneeId: user.sub }, { assigneeId: null }] }),
      },
      orderBy: [{ dueAt: 'asc' }],
      take: 20,
      include: {
        equipment: { include: { equipmentType: true } },
        plan: { select: { id: true, name: true } },
      },
    });
    return tasks;
  }

  @Cron(CronExpression.EVERY_HOUR)
  async checkOverdueTasks(): Promise<void> {
    try {
      const now = new Date();
      const overdue = await this.prisma.inspectionTask.findMany({
        where: { status: { in: ['PENDING', 'IN_PROGRESS'] }, dueAt: { lt: now } },
        take: 50,
        include: { equipment: true, plan: true },
      });
      if (overdue.length === 0) return;
      await this.prisma.inspectionTask.updateMany({
        where: { id: { in: overdue.map((t) => t.id) } },
        data: { status: 'OVERDUE' },
      });
      const notifyPlans = overdue.filter((t) => t.plan.notifyEnabled);
      if (notifyPlans.length > 0) {
        await this.notifications.dispatchWebhook({
          title: `逾期巡检提醒 (${notifyPlans.length} 项)`,
          markdown: `发现 **${notifyPlans.length}** 项消防器材巡检任务已超期未检，请立即安排处理。`,
        });
      }
    } catch (err) {
      this.logger.warn(`Overdue check skipped: ${(err as Error).message}`);
    }
  }
}
