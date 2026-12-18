import { ForbiddenException } from '@nestjs/common';
import { PlansService } from './plans.service';

describe('PlansService scope and idempotent task generation', () => {
  const admin = { sub: 3, username: 'admin', fullName: 'Admin', role: 'FACTORY_ADMIN' as const, factoryIds: [2] };

  it('rejects generating tasks for a plan in another factory', async () => {
    const prisma = { inspectionPlan: { findUnique: jest.fn().mockResolvedValue({ id: 1, factoryId: 1, assigneeId: null }) } };
    const service = new PlansService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    await expect(service.generateTasks(admin, 1)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not let a factory admin mutate a global plan', async () => {
    const prisma = { inspectionPlan: { findUnique: jest.fn().mockResolvedValue({ id: 1, factoryId: null }) } };
    const service = new PlansService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    await expect(service.update(admin, 1, { name: 'x' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.generateTasks(admin, 1)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('uses a skip-duplicates createMany inside a transaction so concurrent runs generate each task once', async () => {
    const tx = {
      inspectionTask: { createMany: jest.fn().mockResolvedValue({ count: 2 }) },
      inspectionPlan: { update: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      inspectionPlan: { findUnique: jest.fn().mockResolvedValue({ id: 1, factoryId: 2, assigneeId: null }) },
      equipment: { findMany: jest.fn().mockResolvedValue([{ id: 10, factoryId: 2 }, { id: 11, factoryId: 2 }]) },
      $transaction: jest.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
      inspectionTask: { create: jest.fn() },
    };
    const service = new PlansService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    const result = await service.generateTasks(admin, 1);
    expect(result.created).toBe(2);
    expect(tx.inspectionTask.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
    expect(prisma.inspectionTask.create).not.toHaveBeenCalled();
  });

  it('intersects myTasks factoryId filter with user assignments', async () => {
    const prisma = { inspectionTask: { findMany: jest.fn().mockResolvedValue([]) } };
    const service = new PlansService(prisma as never, { dispatchWebhook: jest.fn() } as never);
    await service.myTasks(admin, 1);
    expect(prisma.inspectionTask.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ factoryId: { in: [-1] } }),
    }));
  });
});
