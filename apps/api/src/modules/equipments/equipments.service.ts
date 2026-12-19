import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import ExcelJS from 'exceljs';
import QRCode from 'qrcode';
import { randomUUID } from 'crypto';
import { computeEquipmentLifecycle, equipmentCreateSchema, parseQrPayload } from '@fire-patrol/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { getEnv } from '../../config/env';
import { AuthUserPayload, buildFactoryWhere, canAccessFactory, resolveScopedFactoryIds } from '../../common/utils/factory-scope';

@Injectable()
export class EquipmentsService {
  constructor(private readonly prisma: PrismaService) {}

  async listTypes() {
    return this.prisma.equipmentType.findMany({
      orderBy: { id: 'asc' },
      include: { checklistTemplates: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
    });
  }

  async createType(body: { code: string; name: string; category?: string; defaultShelfLifeYears?: number }) {
    if (!body?.code || !body?.name) throw new BadRequestException('类型编码与名称必填');
    return this.prisma.equipmentType.create({
      data: {
        code: body.code.trim().toUpperCase(),
        name: body.name.trim(),
        category: body.category?.trim() || '灭火器',
        defaultShelfLifeYears: Number(body.defaultShelfLifeYears || 10),
      },
    });
  }

  async upsertTemplateItem(typeId: number, body: { itemName: string; inputType?: 'PASS_FAIL' | 'NUMBER'; unit?: string; minValue?: number; maxValue?: number; sortOrder?: number }) {
    if (!body?.itemName?.trim()) throw new BadRequestException('检查项名称必填');
    const nextOrder = body.sortOrder ?? ((await this.prisma.checklistTemplate.count({ where: { typeId } })) + 1);
    return this.prisma.checklistTemplate.upsert({
      where: { typeId_sortOrder: { typeId, sortOrder: nextOrder } },
      update: {
        itemName: body.itemName.trim(),
        inputType: body.inputType || 'PASS_FAIL',
        unit: body.unit ?? null,
        minValue: body.minValue ?? null,
        maxValue: body.maxValue ?? null,
        isActive: true,
      },
      create: {
        typeId,
        itemName: body.itemName.trim(),
        inputType: body.inputType || 'PASS_FAIL',
        unit: body.unit ?? null,
        minValue: body.minValue ?? null,
        maxValue: body.maxValue ?? null,
        sortOrder: nextOrder,
      },
    });
  }

  async deleteTemplateItem(id: number) {
    return this.prisma.checklistTemplate.update({ where: { id }, data: { isActive: false } });
  }

  async list(
    user: AuthUserPayload,
    query: { factoryId?: number; typeId?: number; status?: string; q?: string; page?: number; pageSize?: number },
  ) {
    const page = Math.max(1, Number(query.page || 1));
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize || 20)));
    const scopedFactoryIds = resolveScopedFactoryIds(user, query.factoryId);
    const where: Prisma.EquipmentWhereInput = {
      ...(scopedFactoryIds ? { factoryId: { in: scopedFactoryIds } } : {}),
      ...(query.typeId ? { typeId: Number(query.typeId) } : {}),
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.q
        ? {
            OR: [
              { code: { contains: query.q, mode: 'insensitive' } },
              { name: { contains: query.q, mode: 'insensitive' } },
              { locationText: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, items] = await Promise.all([
      this.prisma.equipment.count({ where }),
      this.prisma.equipment.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { equipmentType: true, factory: true, location: true },
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async findByCodeOrNfc(user: AuthUserPayload, rawCode: string) {
    const code = parseQrPayload(rawCode);
    const numericId = /^\d+$/.test(code) ? Number(code) : -1;
    const equipment = await this.prisma.equipment.findFirst({
      where: {
        OR: [{ code }, { id: numericId }, { nfcUid: code }, { qrToken: code }],
      },
      include: {
        equipmentType: { include: { checklistTemplates: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } } },
        factory: true,
        location: true,
        inspectionLogs: {
          take: 3,
          orderBy: { inspectionTime: 'desc' },
          include: { inspector: { select: { fullName: true } } },
        },
      },
    });
    if (!equipment) throw new NotFoundException(`未找到编号为 ${code} 的消防器材`);
    if (!canAccessFactory(user, equipment.factoryId)) {
      throw new ForbiddenException('该器材不属于您授权的厂区');
    }
    return equipment;
  }

  async create(user: AuthUserPayload, rawInput: unknown) {
    const input = equipmentCreateSchema.parse(rawInput);
    if (!canAccessFactory(user, input.factoryId)) throw new ForbiddenException('无权在该厂区新增器材');
    await this.assertLocationInFactory(input.factoryId, input.locationId);
    const prodDate = new Date(input.productionDate);
    const lifecycle = computeEquipmentLifecycle({
      category: input.name,
      productionDate: prodDate,
    });
    return this.prisma.equipment.create({
      data: {
        code: input.code.trim(),
        qrToken: randomUUID(),
        nfcUid: input.nfcUid?.trim() || null,
        name: input.name.trim(),
        typeId: input.typeId,
        factoryId: input.factoryId,
        locationId: input.locationId ?? null,
        locationText: input.locationText.trim(),
        specifications: input.specifications?.trim() || null,
        productionDate: prodDate,
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : lifecycle.expiryDate,
        nextHydrotestDate: lifecycle.firstHydrotestDate,
        status: input.status || 'NORMAL',
      },
      include: { equipmentType: true, factory: true },
    });
  }

  async update(user: AuthUserPayload, id: number, body: Record<string, unknown>) {
    const existing = await this.prisma.equipment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('器材不存在');
    if (!canAccessFactory(user, existing.factoryId)) throw new ForbiddenException('无权修改该厂区器材');

    for (const [field, label] of [['name', '器材名称'], ['locationText', '具体位置']] as const) {
      if (body[field] !== undefined && (typeof body[field] !== 'string' || !body[field].trim())) {
        throw new BadRequestException(`请填写${label}`);
      }
    }
    const validStatuses = ['NORMAL', 'ABNORMAL', 'NEAR_EXPIRY', 'EXPIRED', 'SCRAPPED'];
    if (body.status !== undefined && !validStatuses.includes(String(body.status))) {
      throw new BadRequestException('无效的器材状态');
    }
    let expiryDate: Date | undefined;
    if (body.expiryDate !== undefined) {
      expiryDate = new Date(String(body.expiryDate));
      if (Number.isNaN(expiryDate.getTime())) throw new BadRequestException('无效的有效期日期');
      if (expiryDate < existing.productionDate) throw new BadRequestException('有效截止日不能早于生产日期');
    }

    return this.prisma.equipment.update({
      where: { id },
      data: {
        name: body.name ? String(body.name).trim() : undefined,
        locationText: body.locationText ? String(body.locationText).trim() : undefined,
        specifications: body.specifications !== undefined ? String(body.specifications) : undefined,
        status: body.status ? (body.status as never) : undefined,
        expiryDate,
        nfcUid: body.nfcUid !== undefined ? (body.nfcUid ? String(body.nfcUid).trim() : null) : undefined,
      },
    });
  }

  async remove(user: AuthUserPayload, id: number) {
    const existing = await this.prisma.equipment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('器材不存在');
    if (!canAccessFactory(user, existing.factoryId)) throw new ForbiddenException('无权删除该厂区器材');
    try {
      return await this.prisma.equipment.delete({ where: { id } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
        throw new ConflictException('器材已有点检、隐患或巡检任务记录，不能永久删除，请改为报废');
      }
      throw error;
    }
  }

  getUnifiedQrContent(code: string): string {
    const base = getEnv().publicBaseUrl;
    return `${base}/q/${encodeURIComponent(code)}`;
  }

  async generateQrDataUrl(user: AuthUserPayload, code: string) {
    const equipment = await this.findByCodeOrNfc(user, code);
    const content = this.getUnifiedQrContent(equipment.code);
    const dataUrl = await QRCode.toDataURL(content, { width: 360, margin: 1, color: { dark: '#0F172A', light: '#FFFFFF' } });
    return { code: equipment.code, qrContent: content, dataUrl };
  }

  async exportExcel(user: AuthUserPayload, factoryId?: number): Promise<Buffer> {
    const factoryIds = resolveScopedFactoryIds(user, factoryId);
    const items = await this.prisma.equipment.findMany({
      where: factoryIds ? { factoryId: { in: factoryIds } } : {},
      orderBy: { updatedAt: 'desc' },
      include: { equipmentType: true, factory: true },
    });
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('消防器材台账');
    ws.columns = [
      { header: '器材编号', key: 'code', width: 18 },
      { header: '名称', key: 'name', width: 24 },
      { header: '类型', key: 'type', width: 18 },
      { header: '厂区', key: 'factory', width: 14 },
      { header: '位置', key: 'locationText', width: 26 },
      { header: '规格型号', key: 'specifications', width: 18 },
      { header: '状态', key: 'status', width: 14 },
      { header: '有效期', key: 'expiryDate', width: 14 },
      { header: '统一码链接', key: 'qr', width: 42 },
    ];
    for (const row of items) {
      ws.addRow({
        code: row.code,
        name: row.name,
        type: row.equipmentType.name,
        factory: row.factory.name,
        locationText: row.locationText,
        specifications: row.specifications || '',
        status: row.status,
        expiryDate: row.expiryDate.toISOString().slice(0, 10),
        qr: this.getUnifiedQrContent(row.code),
      });
    }
    const arrayBuffer = await wb.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  async importExcel(user: AuthUserPayload, buffer: Buffer): Promise<{ created: number; errors: string[] }> {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ExcelJS.Buffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new BadRequestException('Excel 中无有效工作表');
    const factories = await this.listFactoriesRaw(user);
    const types = await this.prisma.equipmentType.findMany();
    const defaultFactory = factories[0];
    const defaultType = types[0];
    if (!defaultFactory || !defaultType) throw new BadRequestException('缺少默认厂区或器材类型');

    let created = 0;
    const errors: string[] = [];
    const rowQueue: Array<{ code: string; name: string; locationText: string; specifications: string }> = [];
    ws.eachRow((row, idx) => {
      if (idx === 1) return;
      const code = String(row.getCell(1).value || '').trim();
      const name = String(row.getCell(2).value || '').trim();
      const locationText = String(row.getCell(3).value || defaultFactory.name).trim();
      const specifications = String(row.getCell(4).value || '').trim();
      if (!code || !name) return;
      rowQueue.push({ code, name, locationText, specifications });
    });
    for (const item of rowQueue.splice(0)) {
      try {
        const fName = item.locationText.split('·')[0]?.trim() || '';
        if (!fName) {
          errors.push(`跳过 ${item.code}: 缺少厂区名称（格式：厂区名 · 位置）`);
          continue;
        }
        const matchedFactory = factories.find((f) => f.name === fName);
        if (!matchedFactory) {
          errors.push(`跳过 ${item.code}: 厂区不存在或无权导入 ${fName}`);
          continue;
        }
        if (!canAccessFactory(user, matchedFactory.id)) {
          errors.push(`跳过 ${item.code}: 无权导入厂区 ${matchedFactory.name}`);
          continue;
        }
        const lifecycle = computeEquipmentLifecycle({ category: item.name, productionDate: new Date() });
        const existing = await this.prisma.equipment.findUnique({ where: { code: item.code } });
        if (existing) {
          if (existing.factoryId !== matchedFactory.id || !canAccessFactory(user, existing.factoryId)) {
            errors.push(`跳过 ${item.code}: 编号已属于其他厂区或未授权厂区`);
            continue;
          }
          await this.prisma.equipment.update({
            where: { id: existing.id },
            data: { name: item.name, locationText: item.locationText, specifications: item.specifications || null, factoryId: matchedFactory.id },
          });
        } else {
          await this.prisma.equipment.create({
            data: {
              code: item.code,
              qrToken: randomUUID(),
              name: item.name,
              typeId: defaultType.id,
              factoryId: matchedFactory.id,
              locationText: item.locationText,
              specifications: item.specifications || null,
              productionDate: new Date(),
              expiryDate: lifecycle.expiryDate,
              nextHydrotestDate: lifecycle.firstHydrotestDate,
            },
          });
        }
        created++;
      } catch (e) {
        errors.push(`行 ${item.code}: ${(e as Error).message}`);
      }
    }
    return { created, errors };
  }

  private async listFactoriesRaw(user: AuthUserPayload) {
    return this.prisma.factory.findMany({
      where: user.role === 'SUPER_ADMIN' ? {} : { id: { in: user.factoryIds.length ? user.factoryIds : [-1] } },
      orderBy: { id: 'asc' },
    });
  }

  private async assertLocationInFactory(factoryId: number, locationId: number | null | undefined): Promise<void> {
    if (!locationId) return;
    const location = await this.prisma.location.findUnique({ where: { id: locationId }, select: { factoryId: true } });
    if (!location || location.factoryId !== factoryId) throw new BadRequestException('点位不属于该厂区');
  }
}
