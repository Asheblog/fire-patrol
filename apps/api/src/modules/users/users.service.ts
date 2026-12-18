import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUserPayload, canAccessFactory, resolveScopedFactoryIds } from '../../common/utils/factory-scope';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(actor: AuthUserPayload) {
    const scopeIds = resolveScopedFactoryIds(actor);
    return this.prisma.user.findMany({
      where: actor.role === 'SUPER_ADMIN' ? {} : { factoryAssignments: { some: { factoryId: { in: scopeIds } } } },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        username: true,
        fullName: true,
        phone: true,
        primaryRole: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        factoryAssignments: { include: { factory: { select: { id: true, code: true, name: true } } } },
      },
    });
  }

  async create(actor: AuthUserPayload, body: { username: string; password: string; fullName: string; role?: RoleCode; factoryIds?: number[]; phone?: string }) {
    if (!body?.username || !body?.password || !body?.fullName) {
      throw new BadRequestException('用户名、密码、姓名必填');
    }
    const role = body.role || 'INSPECTOR';
    if (body.password.length < 6) throw new BadRequestException('密码长度不能少于 6 位');
    if (!Object.values(RoleCode).includes(role)) throw new BadRequestException('角色不存在');
    this.assertCanAssignRole(actor, role);
    const factoryIds = Array.isArray(body.factoryIds) ? Array.from(new Set(body.factoryIds)) : [];
    this.assertCanAssignFactories(actor, factoryIds);
    const passwordHash = await bcrypt.hash(body.password, 10);
    return this.prisma.$transaction(async (tx) => {
      const roleRecord = await tx.role.findUnique({ where: { code: role, isActive: true } });
      if (!roleRecord) throw new BadRequestException('角色不存在或已停用');
      const user = await tx.user.create({
        data: {
          username: body.username.trim(),
          passwordHash,
          fullName: body.fullName.trim(),
          phone: body.phone?.trim() || null,
          primaryRole: role,
          defaultFactoryId: factoryIds[0] ?? null,
          factoryAssignments: { create: factoryIds.map((fid) => ({ factoryId: fid })) },
        },
        select: { id: true, username: true, fullName: true, primaryRole: true, isActive: true },
      });
      await tx.userRole.create({ data: { userId: user.id, roleId: roleRecord.id } });
      return user;
    });
  }

  async update(actor: AuthUserPayload, id: number, body: { fullName?: string; role?: RoleCode; isActive?: boolean; password?: string; factoryIds?: number[] }) {
    if (id === actor.sub && (body.isActive === false || (body.role && body.role !== actor.role))) {
      throw new BadRequestException('不能停用或降级当前登录账号');
    }
    const existing = await this.prisma.user.findUnique({
      where: { id },
      include: { factoryAssignments: { select: { factoryId: true } } },
    });
    if (!existing) throw new NotFoundException('用户不存在');
    if (actor.role !== 'SUPER_ADMIN') {
      if (existing.primaryRole === 'SUPER_ADMIN') throw new ForbiddenException('无权修改超级管理员');
      const managesUser =
        existing.factoryAssignments.length > 0 && existing.factoryAssignments.every((a) => canAccessFactory(actor, a.factoryId));
      if (!managesUser) throw new ForbiddenException('无权修改其他厂区用户');
    }
    if (body.role !== undefined) {
      if (!Object.values(RoleCode).includes(body.role)) throw new BadRequestException('角色不存在');
      this.assertCanAssignRole(actor, body.role);
    }
    if (Array.isArray(body.factoryIds)) this.assertCanAssignFactories(actor, Array.from(new Set(body.factoryIds)));
    const data: Record<string, unknown> = {
      fullName: body.fullName?.trim(),
      primaryRole: body.role,
      isActive: body.isActive,
    };
    if (body.password !== undefined) {
      if (body.password.length < 6) throw new BadRequestException('密码长度不能少于 6 位');
      data.passwordHash = await bcrypt.hash(body.password, 10);
    }
    return this.prisma.$transaction(async (tx) => {
      if (Array.isArray(body.factoryIds)) {
        await tx.userFactory.deleteMany({ where: { userId: id } });
        if (body.factoryIds.length > 0) {
          await tx.userFactory.createMany({ data: body.factoryIds.map((fid) => ({ userId: id, factoryId: fid })), skipDuplicates: true });
        }
        data.defaultFactoryId = body.factoryIds[0] ?? null;
      }
      if (body.role !== undefined) {
        const roleRecord = await tx.role.findUnique({ where: { code: body.role, isActive: true } });
        if (!roleRecord) throw new BadRequestException('角色不存在或已停用');
        await tx.userRole.deleteMany({ where: { userId: id } });
        await tx.userRole.upsert({
          where: { userId_roleId: { userId: id, roleId: roleRecord.id } },
          update: {},
          create: { userId: id, roleId: roleRecord.id },
        });
      }
      return tx.user.update({ where: { id }, data });
    });
  }

  private assertCanAssignRole(actor: AuthUserPayload, role: RoleCode): void {
    if (actor.role !== 'SUPER_ADMIN' && role !== 'INSPECTOR' && role !== 'RECTIFIER' && role !== 'AUDITOR') {
      throw new ForbiddenException('无权分配该角色');
    }
  }

  private assertCanAssignFactories(actor: AuthUserPayload, factoryIds: number[]): void {
    if (actor.role === 'SUPER_ADMIN') return;
    if (actor.role !== 'FACTORY_ADMIN') throw new ForbiddenException('无权分配用户厂区');
    if (factoryIds.some((id) => !canAccessFactory(actor, id))) throw new ForbiddenException('不能分配未授权厂区');
  }

  async rolesAndPermissions() {
    return this.prisma.role.findMany({
      orderBy: { level: 'desc' },
      include: { rolePermissions: { include: { permission: true } } },
    });
  }

  async auditLogs(user: AuthUserPayload, take = 50) {
    return this.prisma.auditLog.findMany({
      where: user.role === 'SUPER_ADMIN' ? {} : { factoryId: { in: user.factoryIds.length ? user.factoryIds : [-1] } },
      orderBy: { timestamp: 'desc' },
      take,
      include: { user: { select: { username: true, fullName: true } }, factory: { select: { name: true } } },
    });
  }
}
