import { BadRequestException } from '@nestjs/common';
import { FactoriesService } from './factories.service';

describe('FactoriesService write boundaries', () => {
  const admin = { sub: 1, username: 'admin', fullName: 'Admin', role: 'FACTORY_ADMIN' as const, factoryIds: [2] };

  it('does not let a factory admin create or delete facilities (privileged config)', async () => {
    const prisma = { factory: { create: jest.fn() }, location: { findUnique: jest.fn(), delete: jest.fn(), create: jest.fn() } };
    const service = new FactoriesService(prisma as never);
    await expect(service.createFactory(admin, { code: 'X', name: 'X' })).rejects.toThrow(/超级管理员/);
    await expect(service.createLocation(admin, { factoryId: 1, name: 'L', code: 'L' })).rejects.toThrow(/厂区/);
    expect(prisma.factory.create).not.toHaveBeenCalled();
    expect(prisma.location.create).not.toHaveBeenCalled();
  });

  it('rejects creating a child location under a parent in another factory', async () => {
    const prisma = {
      location: {
        findUnique: jest.fn().mockResolvedValue({ id: 7, factoryId: 1 }),
        create: jest.fn(),
      },
    };
    const service = new FactoriesService(prisma as never);
    await expect(service.createLocation(admin, { factoryId: 2, parentId: 7, name: 'L', code: 'L' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.location.create).not.toHaveBeenCalled();
  });

  it('enforces factory scope on deleting a location', async () => {
    const prisma = { location: { findUnique: jest.fn().mockResolvedValue({ id: 7, factoryId: 1 }), delete: jest.fn() } };
    const service = new FactoriesService(prisma as never);
    await expect(service.deleteLocation(admin, 7)).rejects.toThrow(/无权/);
    expect(prisma.location.delete).not.toHaveBeenCalled();
  });
});
