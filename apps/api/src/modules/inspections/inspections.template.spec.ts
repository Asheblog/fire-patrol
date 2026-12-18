import { BadRequestException } from '@nestjs/common';
import { InspectionsService } from './inspections.service';

describe('InspectionsService real checklist template bounds', () => {
  const user = { sub: 10, username: 'inspector10', fullName: 'Inspector', role: 'INSPECTOR' as const, factoryIds: [1] };

  function setup(templates: Array<{ id: number; typeId: number; itemName: string; inputType: 'PASS_FAIL' | 'NUMBER'; minValue: number | null; maxValue: number | null; isActive: boolean }>) {
    const tx = {
      inspectionLog: { create: jest.fn().mockResolvedValue({ id: 55 }) },
      equipment: { update: jest.fn() },
      inspectionTask: { findFirst: jest.fn().mockResolvedValue(null), update: jest.fn() },
      issue: { create: jest.fn().mockResolvedValue({ id: 3, ticketNo: 'T' }) },
    };
    const prisma = {
      inspectionLog: { findUnique: jest.fn() },
      equipment: {
        findUnique: jest.fn().mockResolvedValue({
          id: 1, code: 'EQ-1', factoryId: 1, name: 'Ext', locationText: 'A', typeId: 7,
          equipmentType: { id: 7, name: 'Ext', checklistTemplates: templates },
        }),
      },
      $transaction: jest.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    };
    const notifications = { dispatchWebhook: jest.fn().mockResolvedValue(undefined) };
    return { service: new InspectionsService(prisma as never, notifications as never), prisma, tx };
  }

  const payload = (item: Record<string, unknown>) => ({
    equipmentCode: 'EQ-1', overallResult: 'NORMAL', description: '', inspectionImageUrls: ['/a.png'],
    checklistResults: [item], source: 'H5',
  });

  it('marks result abnormal by real template maxValue even when client claims NORMAL', async () => {
    const { service, tx } = setup([{ id: 12, typeId: 7, itemName: '自定义称重', inputType: 'NUMBER', minValue: 10, maxValue: 20, isActive: true }]);
    const result = await service.submit(user, payload({ templateId: 12, itemName: '自定义称重', result: 'NORMAL', numericValue: 25 }));
    expect(result.overallResult).toBe('ABNORMAL');
    expect(tx.issue.create).toHaveBeenCalledTimes(1);
  });

  it('passes when numeric value is within real template bounds', async () => {
    const { service, tx } = setup([{ id: 12, typeId: 7, itemName: '实测压力值（MPa）', inputType: 'NUMBER', minValue: 0.9, maxValue: 1.4, isActive: true }]);
    const result = await service.submit(user, payload({ templateId: 12, itemName: '实测压力值（MPa）', result: 'NORMAL', numericValue: 1.2 }));
    expect(result.overallResult).toBe('NORMAL');
    expect(tx.issue.create).not.toHaveBeenCalled();
  });

  it('rejects a templateId belonging to another equipment type', async () => {
    const { service, prisma } = setup([{ id: 12, typeId: 7, itemName: '自定义称重', inputType: 'NUMBER', minValue: 10, maxValue: 20, isActive: true }]);
    await expect(service.submit(user, payload({ templateId: 99, itemName: '自定义称重', result: 'NORMAL', numericValue: 15 }))).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects an inactive template even if it exists on the type', async () => {
    const { service } = setup([{ id: 12, typeId: 7, itemName: '旧项', inputType: 'NUMBER', minValue: 10, maxValue: 20, isActive: false }]);
    await expect(service.submit(user, payload({ templateId: 12, itemName: '旧项', result: 'NORMAL', numericValue: 15 }))).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a numeric checklist item without templateId when templates exist', async () => {
    const { service } = setup([{ id: 12, typeId: 7, itemName: '实测压力值（MPa）', inputType: 'NUMBER', minValue: 0.9, maxValue: 1.4, isActive: true }]);
    await expect(service.submit(user, payload({ itemName: '实测压力值（MPa）', result: 'NORMAL', numericValue: 0.1 }))).rejects.toBeInstanceOf(BadRequestException);
  });
});
