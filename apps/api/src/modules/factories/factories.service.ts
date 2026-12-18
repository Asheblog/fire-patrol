import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUserPayload, buildFactoryWhere, canAccessFactory } from '../../common/utils/factory-scope';

@Injectable()
export class FactoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async listFactories(user: AuthUserPayload) {
    const where = user.role === 'SUPER_ADMIN' ? {} : { id: { in: user.factoryIds.length ? user.factoryIds : [-1] } };
    return this.prisma.factory.findMany({
      where: { ...where, isActive: true },
      orderBy: { id: 'asc' },
      include: { _count: { select: { equipments: true, locations: true } } },
    });
  }

  async createFactory(body: { code: string; name: string; address?: string; contactName?: string; contactPhone?: string }) {
    if (!body?.code || !body?.name) throw new BadRequestException('厂区编码与名称不能为空');
    return this.prisma.factory.create({
      data: {
        code: body.code.trim().toUpperCase(),
        name: body.name.trim(),
        address: body.address?.trim() || null,
        contactName: body.contactName?.trim() || null,
        contactPhone: body.contactPhone?.trim() || null,
      },
    });
  }

  async updateFactory(id: number, body: { name?: string; address?: string; contactName?: string; contactPhone?: string; isActive?: boolean }) {
    return this.prisma.factory.update({
      where: { id },
      data: {
        name: body.name?.trim(),
        address: body.address?.trim(),
        contactName: body.contactName?.trim(),
        contactPhone: body.contactPhone?.trim(),
        isActive: body.isActive,
      },
    });
  }

  async listLocations(user: AuthUserPayload, factoryId?: number) {
    if (factoryId && !canAccessFactory(user, factoryId)) {
      throw new ForbiddenException('无权访问该厂区');
    }
    const scope = buildFactoryWhere(user);
    return this.prisma.location.findMany({
      where: {
        ...(factoryId ? { factoryId } : scope),
      },
      orderBy: [{ factoryId: 'asc' }, { level: 'asc' }, { name: 'asc' }],
    });
  }

  async createLocation(body: { factoryId: number; name: string; code: string; level?: string; parentId?: number; floorplanX?: number; floorplanY?: number }) {
    if (!body?.factoryId || !body?.name || !body?.code) throw new BadRequestException('厂区、名称与编码必填');
    return this.prisma.location.create({
      data: {
        factoryId: body.factoryId,
        name: body.name.trim(),
        code: body.code.trim().toUpperCase(),
        level: body.level || 'AREA',
        parentId: body.parentId ?? null,
        floorplanX: body.floorplanX ?? null,
        floorplanY: body.floorplanY ?? null,
      },
    });
  }

  async deleteLocation(id: number) {
    const loc = await this.prisma.location.findUnique({ where: { id } });
    if (!loc) throw new NotFoundException('点位不存在');
    return this.prisma.location.delete({ where: { id } });
  }
}
