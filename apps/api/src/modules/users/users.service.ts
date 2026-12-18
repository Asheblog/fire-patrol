import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthUserPayload } from '../../common/utils/factory-scope';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    return this.prisma.user.findMany({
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

  async create(body: { username: string; password: string; fullName: string; role?: RoleCode; factoryIds?: number[]; phone?: string }) {
    if (!body?.username || !body?.password || !body?.fullName) {
      throw new BadRequestException('用户名、密码、姓名必填');
    }
    const passwordHash = await bcrypt.hash(body.password, 10);
    const role = body.role || 'INSPECTOR';
    const factoryIds = Array.isArray(body.factoryIds) ? body.factoryIds : [];
    const user = await this.prisma.user.create({
      data: {
        username: body.username.trim(),
        passwordHash,
        fullName: body.fullName.trim(),
        phone: body.phone?.trim() || null,
        primaryRole: role,
        defaultFactoryId: factoryIds[0] ?? null,
        factoryAssignments: {
          create: factoryIds.map((fid) => ({ factoryId: fid })),
        },
      },
      select: { id: true, username: true, fullName: true, primaryRole: true, isActive: true },
    });
    const roleRecord = await this.prisma.role.findUnique({ where: { code: role } });
    if (roleRecord) {
      await this.prisma.userRole.upsert({
        where: { userId_roleId: { userId: user.id, roleId: roleRecord.id } },
        update: {},
        create: { userId: user.id, roleId: roleRecord.id },
      });
    }
    return user;
  }

  async update(id: number, body: { fullName?: string; role?: RoleCode; isActive?: boolean; password?: string; factoryIds?: number[] }) {
    const existing = await this.prisma.user.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('用户不存在');
    const data: Record<string, unknown> = {
      fullName: body.fullName?.trim(),
      primaryRole: body.role,
      isActive: body.isActive,
    };
    if (body.password && body.password.length >= 6) {
      data.passwordHash = await bcrypt.hash(body.password, 10);
    }
    if (Array.isArray(body.factoryIds)) {
      await this.prisma.userFactory.deleteMany({ where: { userId: id } });
      if (body.factoryIds.length > 0) {
        await this.prisma.userFactory.createMany({
          data: body.factoryIds.map((fid) => ({ userId: id, factoryId: fid })),
          skipDuplicates: true,
        });
      }
      data.defaultFactoryId = body.factoryIds[0] ?? null;
    }
    return this.prisma.user.update({ where: { id }, data });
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
