import { ReportsService } from './reports.service';

describe('ReportsService honest scoped metrics', () => {
  const user = { sub: 4, username: 'u', fullName: 'User', role: 'SUPER_ADMIN' as const, factoryIds: [] };

  it('reports zero trend rate without synthetic floor and filters compliance logs to current month', async () => {
    const prisma = {
      equipment: { count: jest.fn().mockResolvedValue(4), findMany: jest.fn().mockResolvedValue([]) },
      issue: { count: jest.fn().mockResolvedValue(1), findMany: jest.fn().mockResolvedValue([]) },
      inspectionTask: {
        count: jest.fn().mockImplementation(async (args: { where: Record<string, unknown> }) => {
          if (args.where.status === 'COMPLETED') return 1;
          if (args.where.status && typeof args.where.status === 'object') return 1;
          if (args.where.status === 'NORMAL') return 4;
          return 2;
        }),
      },
      inspectionLog: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
      factory: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new ReportsService(prisma as never, { getBranding: jest.fn().mockResolvedValue({}) } as never);
    const dash = await service.dashboard(user, 1);
    expect(dash.monthlyTrend.every((t) => t.rate === 0)).toBe(true);
    expect(dash.kpis.monthCompletionRate).toBe(50);
    await service.complianceReport(user, 1);
    const call = prisma.inspectionLog.findMany.mock.calls[0][0];
    expect(call.where.inspectionTime.gte).toBeInstanceOf(Date);
    expect(call.where.equipment.factoryId).toEqual({ in: [1] });
  });
});
