import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../../prisma/prisma.service';
import { BrandingService } from '../branding/branding.service';
import { AuthUserPayload, resolveScopedFactoryIds } from '../../common/utils/factory-scope';

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly branding: BrandingService,
  ) {}

  async dashboard(user: AuthUserPayload, factoryId?: number) {
    const factoryIds = resolveScopedFactoryIds(user, factoryId);
    const eqWhere = factoryIds ? { factoryId: { in: factoryIds } } : {};
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 3600 * 1000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [totalEquipments, normalCount, abnormalCount, nearExpiryCount, expiredCount, pendingIssues, openTasks, completedTasksMonth] =
      await Promise.all([
        this.prisma.equipment.count({ where: { ...eqWhere, status: { not: 'SCRAPPED' } } }),
        this.prisma.equipment.count({ where: { ...eqWhere, status: 'NORMAL' } }),
        this.prisma.equipment.count({ where: { ...eqWhere, status: 'ABNORMAL' } }),
        this.prisma.equipment.count({ where: { ...eqWhere, expiryDate: { gte: now, lte: in30Days } } }),
        this.prisma.equipment.count({ where: { ...eqWhere, expiryDate: { lt: now } } }),
        this.prisma.issue.count({
          where: {
            status: { in: ['PENDING', 'IN_PROGRESS', 'PENDING_AUDIT'] },
            ...(factoryIds ? { equipment: { factoryId: { in: factoryIds } } } : {}),
          },
        }),
        this.prisma.inspectionTask.count({
          where: {
            status: { in: ['PENDING', 'IN_PROGRESS', 'OVERDUE'] },
            ...(factoryIds ? { factoryId: { in: factoryIds } } : {}),
          },
        }),
        this.prisma.inspectionTask.count({
          where: {
            status: 'COMPLETED',
            completedAt: { gte: monthStart },
            ...(factoryIds ? { factoryId: { in: factoryIds } } : {}),
          },
        }),
      ]);

    const intactRate = totalEquipments > 0 ? Math.round((normalCount / totalEquipments) * 1000) / 10 : 100;
    const [monthTasks, monthCompleted] = await Promise.all([
      this.prisma.inspectionTask.count({
        where: {
          createdAt: { gte: monthStart },
          ...(factoryIds ? { factoryId: { in: factoryIds } } : {}),
        },
      }),
      this.prisma.inspectionTask.count({
        where: {
          createdAt: { gte: monthStart },
          status: 'COMPLETED',
          ...(factoryIds ? { factoryId: { in: factoryIds } } : {}),
        },
      }),
    ]);
    const monthCompletionRate = monthTasks > 0 ? Math.round((monthCompleted / monthTasks) * 1000) / 10 : 0;

    const factories = await this.prisma.factory.findMany({
      where: { isActive: true, ...(factoryIds ? { id: { in: factoryIds } } : {}) },
      orderBy: { id: 'asc' },
      include: {
        equipments: { select: { status: true, lastInspectedAt: true } },
      },
    });

    // 近6月趋势
    const monthlyTrend = await Promise.all(
      Array.from({ length: 6 }, (_, idx) => 5 - idx).map(async (offset) => {
        const mStart = new Date(now.getFullYear(), now.getMonth() - offset, 1);
        const mEnd = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1);
        const monthLogs = await this.prisma.inspectionLog.count({
          where: {
            inspectionTime: { gte: mStart, lt: mEnd },
            ...(factoryIds ? { equipment: { factoryId: { in: factoryIds } } } : {}),
          },
        });
        return {
          month: `${mStart.getMonth() + 1}月`,
          inspections: monthLogs,
          rate: totalEquipments > 0 ? Math.min(100, Math.round((monthLogs / totalEquipments) * 1000) / 10) : 0,
        };
      }),
    );

    const urgentIssues = await this.prisma.issue.findMany({
      where: {
        status: { in: ['PENDING', 'IN_PROGRESS', 'PENDING_AUDIT'] },
        ...(factoryIds ? { equipment: { factoryId: { in: factoryIds } } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
      include: { equipment: { select: { code: true, name: true, locationText: true } } },
    });

    const monitoredEquipments = await this.prisma.equipment.findMany({
      where: {
        ...eqWhere,
        OR: [{ status: { in: ['ABNORMAL', 'NEAR_EXPIRY', 'EXPIRED'] } }, { expiryDate: { lte: in30Days } }],
      },
      orderBy: { expiryDate: 'asc' },
      take: 8,
      include: { equipmentType: true, factory: true },
    });

    return {
      kpis: {
        totalEquipments,
        intactRate,
        monthCompletionRate,
        completedTasksMonth,
        openTasks,
        pendingIssues,
        nearExpiryCount,
        expiredCount,
        abnormalCount,
      },
      factoryStats: factories.map((f) => ({
        id: f.id,
        name: f.name,
        code: f.code,
        total: f.equipments.length,
        abnormal: f.equipments.filter((e) => e.status === 'ABNORMAL').length,
        rate: f.equipments.length ? Math.round((f.equipments.filter((e) => e.status === 'NORMAL').length / f.equipments.length) * 100) : 100,
      })),
      monthlyTrend,
      urgentIssues,
      monitoredEquipments,
    };
  }

  async complianceReport(user: AuthUserPayload, factoryId?: number) {
    const branding = await this.branding.getBranding();
    const dash = await this.dashboard(user, factoryId);
    const factoryIds = resolveScopedFactoryIds(user, factoryId);
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const logsThisMonth = await this.prisma.inspectionLog.findMany({
      where: {
        inspectionTime: { gte: monthStart },
        ...(factoryIds ? { equipment: { factoryId: { in: factoryIds } } } : {}),
      },
      orderBy: { inspectionTime: 'desc' },
      take: 100,
      include: { equipment: { select: { code: true, name: true, locationText: true } }, inspector: { select: { fullName: true } } },
    });
    return {
      branding,
      reportMeta: {
        title: `${now.getFullYear()}年${now.getMonth() + 1}月消防器材巡检合规报告`,
        standardRef: 'GB 25201 / GA 95 / GB 50444',
        generatedAt: now.toISOString(),
        generatedBy: user.fullName,
      },
      summary: dash.kpis,
      factoryStats: dash.factoryStats,
      recentLogs: logsThisMonth,
    };
  }

  async exportIssuesExcel(user: AuthUserPayload): Promise<Buffer> {
    const factoryIds = resolveScopedFactoryIds(user);
    const issues = await this.prisma.issue.findMany({
      where: factoryIds ? { equipment: { factoryId: { in: factoryIds } } } : {},
      orderBy: { createdAt: 'desc' },
      include: { equipment: { select: { code: true, name: true, locationText: true } } },
    });
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('隐患闭环台账');
    ws.columns = [
      { header: '隐患单号', key: 'ticketNo', width: 20 },
      { header: '器材编号', key: 'code', width: 16 },
      { header: '位置', key: 'location', width: 24 },
      { header: '严重程度', key: 'severity', width: 12 },
      { header: '状态', key: 'status', width: 14 },
      { header: '问题描述', key: 'description', width: 36 },
      { header: '整改说明', key: 'solution', width: 36 },
      { header: '上报时间', key: 'createdAt', width: 20 },
    ];
    for (const i of issues) {
      ws.addRow({
        ticketNo: i.ticketNo,
        code: i.equipment.code,
        location: i.equipment.locationText,
        severity: i.severity,
        status: i.status,
        description: i.description,
        solution: i.solution || '',
        createdAt: i.createdAt.toISOString().replace('T', ' ').slice(0, 19),
      });
    }
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}
