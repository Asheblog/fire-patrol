import { ForbiddenException } from '@nestjs/common';
import { InspectionsService } from './inspections.service';

describe('InspectionsService submit atomicity and idempotency', () => {
  const user = { sub: 10, username: 'inspector10', fullName: 'Inspector', role: 'INSPECTOR' as const, factoryIds: [1] };
  const payload = {
    equipmentCode: 'EQ-1',
    clientSubmissionId: '11111111-1111-4111-8111-111111111111',
    overallResult: 'ABNORMAL',
    description: 'broken',
    inspectionImageUrls: ['/uploads/a.png'],
    checklistResults: [{ templateId: 1, itemName: 'seal', result: 'ABNORMAL', note: '' }],
    source: 'H5',
  };

  function setup() {
    const tx = {
      inspectionLog: { create: jest.fn().mockResolvedValue({ id: 55 }) },
      equipment: { update: jest.fn(), findUnique: jest.fn() },
      inspectionTask: { findFirst: jest.fn().mockResolvedValue(null), update: jest.fn() },
      issue: { create: jest.fn().mockResolvedValue({ id: 3, ticketNo: 'T' }), count: jest.fn().mockResolvedValue(0) },
    };
    const prisma = {
      inspectionLog: { findUnique: jest.fn(), create: jest.fn(), count: jest.fn(), findMany: jest.fn() },
      equipment: {
        findUnique: jest.fn().mockResolvedValue({ id: 1, code: 'EQ-1', factoryId: 1, typeId: 5, name: 'Ext', locationText: 'A', equipmentType: { id: 5, name: 'Ext', checklistTemplates: [{ id: 1, typeId: 5, itemName: 'seal', inputType: 'PASS_FAIL', minValue: null, maxValue: null, isActive: true }] } }),
        update: jest.fn(),
      },
      inspectionTask: { findFirst: jest.fn(), update: jest.fn() },
      issue: { create: jest.fn(), count: jest.fn() },
      $transaction: jest.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const notifications = { dispatchWebhook: jest.fn().mockResolvedValue(undefined) };
    return { service: new InspectionsService(prisma as never, notifications as never), prisma, tx, notifications };
  }

  it('commits log, equipment, task and issue in one transaction before webhook', async () => {
    const { service, prisma, tx, notifications } = setup();
    const result = await service.submit(user, payload);
    expect(result.id).toBe(55);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.inspectionLog.create).toHaveBeenCalledTimes(1);
    expect(tx.issue.create).toHaveBeenCalledTimes(1);
    expect(prisma.issue.create).not.toHaveBeenCalled();
    expect(notifications.dispatchWebhook).toHaveBeenCalledTimes(1);
  });

  it('does not return another inspector\'s submission as this user\'s duplicate', async () => {
    const { service, prisma } = setup();
    prisma.inspectionLog.findUnique.mockResolvedValue({ id: 7, inspectorId: 99, overallResult: 'NORMAL', issue: null, equipment: { factoryId: 1 } });
    await expect(service.submit(user, payload)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a duplicate belonging to another inspector even for super admin', async () => {
    const { service, prisma } = setup();
    const superUser = { ...user, role: 'SUPER_ADMIN' as const, factoryIds: [] };
    prisma.inspectionLog.findUnique.mockResolvedValue({ id: 8, inspectorId: 11, overallResult: 'NORMAL', issue: null, equipment: { factoryId: 2 } });
    await expect(service.submit(superUser, payload)).rejects.toBeInstanceOf(ForbiddenException);
  });
});
