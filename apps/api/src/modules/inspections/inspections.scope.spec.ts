import { ForbiddenException } from '@nestjs/common';
import { InspectionsService } from './inspections.service';

describe('InspectionsService factory-scoped queries', () => {
  const scopedUser = { sub: 4, username: 'insp', fullName: 'Inspector', role: 'INSPECTOR' as const, factoryIds: [1] };

  function setup() {
    const prisma = {
      inspectionLog: { count: jest.fn().mockResolvedValue(0), findMany: jest.fn().mockResolvedValue([]), findUnique: jest.fn() },
    };
    const notifications = { dispatchWebhook: jest.fn() };
    return { service: new InspectionsService(prisma as never, notifications as never), prisma };
  }

  it('intersects requested factory with assigned factories in list', async () => {
    const { service, prisma } = setup();
    await service.list(scopedUser, { factoryId: 999 });
    expect(prisma.inspectionLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ equipment: { factoryId: { in: [-1] } } }),
    }));
    expect(prisma.inspectionLog.count).toHaveBeenCalledWith({ where: { equipment: { factoryId: { in: [-1] } } } });
  });

  it('does not let a non-admin inspect a log from another factory', async () => {
    const { service, prisma } = setup();
    prisma.inspectionLog.findUnique.mockResolvedValue({ id: 11, equipment: { factoryId: 2 } });
    await expect(service.getOne(scopedUser, 11)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('does not treat explicit factoryId=1 as sufficient for a user with no assignments', async () => {
    const { service, prisma } = setup();
    await service.list({ ...scopedUser, factoryIds: [] }, { factoryId: 1 });
    expect(prisma.inspectionLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { equipment: { factoryId: { in: [-1] } } } }));
  });
});
