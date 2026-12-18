import { UsersService } from './users.service';

describe('UsersService access and role consistency', () => {
  const admin = { sub: 1, username: 'boss', fullName: 'Boss', role: 'FACTORY_ADMIN' as const, factoryIds: [2] };

  it('scopes user listing to the admin factories for non-super users', async () => {
    const prisma = { user: { findMany: jest.fn().mockResolvedValue([]) } };
    const service = new UsersService(prisma as never);
    await service.list(admin);
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { factoryAssignments: { some: { factoryId: { in: [2] } } } },
    }));
  });

  it('synchronizes userRoles when primary role changes', async () => {
    const tx = {
      userFactory: { deleteMany: jest.fn(), createMany: jest.fn() },
      userRole: { deleteMany: jest.fn(), upsert: jest.fn(), create: jest.fn() },
      role: { findUnique: jest.fn().mockResolvedValue({ id: 3 }) },
      user: { update: jest.fn().mockResolvedValue({ id: 7, primaryRole: 'AUDITOR' }) },
    };
    const prisma = {
      user: { findUnique: jest.fn().mockResolvedValue({ id: 7, primaryRole: 'INSPECTOR', factoryAssignments: [{ factoryId: 2 }] }), update: jest.fn() },
      $transaction: jest.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const service = new UsersService(prisma as never);
    await service.update(admin, 7, { role: 'AUDITOR' } as never);
    expect(tx.userRole.deleteMany).toHaveBeenCalledWith({ where: { userId: 7 } });
    expect(tx.userRole.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { userId_roleId: { userId: 7, roleId: 3 } } }));
  });

  it('prevents a non-super admin from assigning factories outside scope or creating super admin', async () => {
    const prisma = { user: { create: jest.fn() }, $transaction: jest.fn() };
    const service = new UsersService(prisma as never);
    await expect(service.create(admin, { username: 'evil', password: 'secret1', fullName: 'Evil', role: 'INSPECTOR', factoryIds: [9] })).rejects.toThrow(/厂区/);
    await expect(service.create(admin, { username: 'evil2', password: 'secret1', fullName: 'Evil', role: 'SUPER_ADMIN', factoryIds: [2] })).rejects.toThrow(/角色/);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });
});
