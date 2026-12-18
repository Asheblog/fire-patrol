import { ForbiddenException } from '@nestjs/common';
import { IssuesService } from './issues.service';

describe('IssuesService scope', () => {
  const user = { sub: 8, username: 'admin1', fullName: 'Admin 1', role: 'FACTORY_ADMIN' as const, factoryIds: [1] };

  it('intersects requested factory with user factory scope in list', async () => {
    const prisma = {
      issue: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new IssuesService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    await service.list(user, { factoryId: 2 });
    expect(prisma.issue.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { equipment: { factoryId: { in: [-1] } } },
    }));
  });

  it('rejects reading an issue in another factory', async () => {
    const prisma = { issue: { findUnique: jest.fn().mockResolvedValue({ id: 5, equipment: { factoryId: 2 } }) } };
    const service = new IssuesService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    await expect(service.getOne(user, 5)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('public report requires explicit factory once multiple factories exist and never falls back globally', async () => {
    const prisma = {
      factory: { findMany: jest.fn().mockResolvedValue([{ id: 1 }, { id: 2 }]), findFirst: jest.fn() },
      equipment: { findFirst: jest.fn() },
      issue: { create: jest.fn() },
    };
    const service = new IssuesService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    await expect(service.publicReport({ locationText: 'A', description: 'broken item' })).rejects.toThrow(/厂区/);
    expect(prisma.equipment.findFirst).not.toHaveBeenCalled();
    expect(prisma.issue.create).not.toHaveBeenCalled();
  });

  it('public report binds to the matched factory and rejects an unknown factory code', async () => {
    const prisma = {
      factory: { findMany: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
      equipment: { findFirst: jest.fn().mockResolvedValue({ id: 22, factoryId: 2 }) },
      issue: { create: jest.fn().mockResolvedValue({ ticketNo: 'PUB-1', status: 'PENDING' }) },
    };
    const service = new IssuesService(prisma as never, { dispatchWebhook: jest.fn().mockResolvedValue(undefined) } as never);
    await expect(service.publicReport({ factoryCode: 'NOPE', locationText: 'A', description: 'broken item' })).rejects.toThrow(/厂区/);
    prisma.factory.findFirst.mockResolvedValueOnce({ id: 2 }).mockResolvedValueOnce({ id: 2 });
    await service.publicReport({ factoryCode: 'b', locationText: 'A', description: 'broken item' });
    expect(prisma.equipment.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { factoryId: 2, factory: { isActive: true } } }));
    expect(prisma.issue.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ equipmentId: 22 }) }));
  });

  it('public report preserves single-factory zero-selector contract', async () => {
    const prisma = {
      factory: { findMany: jest.fn().mockResolvedValue([{ id: 1 }]), findFirst: jest.fn() },
      equipment: { findFirst: jest.fn().mockResolvedValue({ id: 11, factoryId: 1 }) },
      issue: { create: jest.fn().mockResolvedValue({ ticketNo: 'PUB-2', status: 'PENDING' }) },
    };
    const service = new IssuesService(prisma as never, { dispatchWebhook: jest.fn().mockResolvedValue(undefined) } as never);
    const result = await service.publicReport({ locationText: 'A', description: 'broken item' });
    expect(result.ticketNo).toBe('PUB-2');
    expect(prisma.equipment.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { factoryId: 1, factory: { isActive: true } } }));
  });

  it('audit rejects a concurrent second transition of the same PENDING_AUDIT issue', async () => {
    const prisma = {
      issue: {
        findUnique: jest.fn().mockResolvedValue({ id: 5, ticketNo: 'ISS-1', equipmentId: 9, status: 'PENDING_AUDIT', equipment: { factoryId: 1 } }),
        update: jest.fn(),
        count: jest.fn(),
      },
      equipment: { update: jest.fn() },
      $transaction: jest.fn(async (cb: (tx: unknown) => unknown) => cb({
        issue: { updateMany: jest.fn().mockResolvedValue({ count: 0 }), count: jest.fn() },
        equipment: { update: jest.fn() },
        issueActivity: { create: jest.fn() },
      })),
    };
    const service = new IssuesService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    await expect(service.audit(user, 5, { approved: true, auditNote: '' })).rejects.toThrow(/状态/);
    expect(prisma.issue.update).not.toHaveBeenCalled();
  });
});
