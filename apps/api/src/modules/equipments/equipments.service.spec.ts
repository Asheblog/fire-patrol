import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { EquipmentsService } from './equipments.service';

describe('EquipmentsService factory-safe import/export and validation', () => {
  const admin = { sub: 2, username: 'a', fullName: 'A', role: 'FACTORY_ADMIN' as const, factoryIds: [2] };

  async function workbook(rows: string[][]): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('sheet');
    ws.addRow(['器材编号', '名称', '位置', '规格']);
    for (const row of rows) ws.addRow(row);
    return Buffer.from(await wb.xlsx.writeBuffer());
  }

  it('does not allow import to overwrite an equipment owned by another factory', async () => {
    const prisma = {
      factory: { findMany: jest.fn().mockResolvedValue([{ id: 2, name: 'B厂' }]) },
      equipmentType: { findMany: jest.fn().mockResolvedValue([{ id: 1 }]) },
      equipment: { findUnique: jest.fn().mockResolvedValue({ id: 9, code: 'FP-1', factoryId: 1 }), update: jest.fn(), create: jest.fn() },
    };
    const service = new EquipmentsService(prisma as never);
    const result = await service.importExcel(admin, await workbook([['FP-1', '灭火器', 'B厂 · 1层', 'ABC4']]));
    expect(result.created).toBe(0);
    expect(result.errors[0]).toMatch(/其他厂区|无权/);
    expect(prisma.equipment.update).not.toHaveBeenCalled();
    expect(prisma.equipment.create).not.toHaveBeenCalled();
  });

  it('rejects unknown factory labels instead of silently falling back to default factory', async () => {
    const prisma = {
      factory: { findMany: jest.fn().mockResolvedValue([{ id: 2, name: 'B厂' }]) },
      equipmentType: { findMany: jest.fn().mockResolvedValue([{ id: 1 }]) },
      equipment: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
    };
    const service = new EquipmentsService(prisma as never);
    const result = await service.importExcel(admin, await workbook([['FP-2', '灭火器', '未知厂 · 1层', 'ABC4']]));
    expect(result.created).toBe(0);
    expect(result.errors[0]).toMatch(/厂区/);
    expect(prisma.equipment.create).not.toHaveBeenCalled();
  });

  it('rejects invalid equipment status/date update instead of letting Prisma throw a 500', async () => {
    const prisma = {
      equipment: { findUnique: jest.fn().mockResolvedValue({ id: 5, factoryId: 2 }), update: jest.fn() },
      location: { findUnique: jest.fn() },
    };
    const service = new EquipmentsService(prisma as never);
    await expect(service.update(admin, 5, { status: 'HACK' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update(admin, 5, { expiryDate: 'not-a-date' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.equipment.update).not.toHaveBeenCalled();
  });

  it('rejects blank names/locations and expiry before production when editing equipment', async () => {
    const prisma = {
      equipment: { findUnique: jest.fn().mockResolvedValue({ id: 5, factoryId: 2, productionDate: new Date('2023-06-01') }), update: jest.fn() },
    };
    const service = new EquipmentsService(prisma as never);
    await expect(service.update(admin, 5, { name: '   ' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update(admin, 5, { locationText: ' ' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update(admin, 5, { expiryDate: '2023-05-31' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.equipment.update).not.toHaveBeenCalled();
  });
});
