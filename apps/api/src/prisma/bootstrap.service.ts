import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { GB_STANDARD_TEMPLATES } from '@fire-patrol/shared';
import { PrismaService } from './prisma.service';
import { getEnv } from '../config/env';

@Injectable()
export class BootstrapService implements OnApplicationBootstrap {
  private readonly logger = new Logger(BootstrapService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    const env = getEnv();
    if (env.nodeEnv === 'test' || !env.autoSeed) return;
    try {
      await this.runIdempotentBootstrap(env.seedDemoData);
    } catch (err) {
      this.logger.error(`Bootstrap seed failed: ${(err as Error).message}`);
    }
  }

  async runIdempotentBootstrap(seedDemoData: boolean): Promise<{ adminCreated: boolean; demoSeeded: boolean }> {
    const env = getEnv();

    // 1. Default Tenant + Branding
    const tenant = await this.prisma.tenant.upsert({
      where: { slug: 'default' },
      update: {},
      create: { slug: 'default', name: env.initBrandName || 'FirePatrol' },
    });

    await this.prisma.tenantBranding.upsert({
      where: { tenantId: tenant.id },
      update: {},
      create: {
        tenantId: tenant.id,
        brandName: env.initBrandName,
        brandSubtitle: env.initBrandSubtitle,
        brandShortName: env.initBrandShortName,
        primaryColor: env.initPrimaryColor,
        logoDarkUrl: '',
        logoLightUrl: '',
        faviconUrl: '',
        sealImageUrl: '',
        copyrightText: `© ${new Date().getFullYear()} ${env.initBrandName} 版权所有`,
      },
    });

    // 2. System RBAC Roles and Permissions
    const roleDefs = [
      { code: 'SUPER_ADMIN' as const, name: '超级管理员', level: 3, description: '全局厂区、用户、白标与系统配置管理' },
      { code: 'FACTORY_ADMIN' as const, name: '厂区安全管理员', level: 2, description: '本厂区台账、巡检计划、隐患整改与报表' },
      { code: 'INSPECTOR' as const, name: '一线点检员', level: 1, description: '扫码执行日常点检与异常上报' },
      { code: 'RECTIFIER' as const, name: '整改专员', level: 1, description: '接收并处理隐患工单与复拍验证' },
      { code: 'AUDITOR' as const, name: '安全复核员', level: 2, description: '复核整改结果并关闭隐患工单' },
    ];
    for (const r of roleDefs) {
      await this.prisma.role.upsert({ where: { code: r.code }, update: { name: r.name, description: r.description, level: r.level }, create: r });
    }

    const permDefs = [
      { code: '*', name: '全部权限', module: 'system' },
      { code: 'dashboard:read', name: '查看看板', module: 'dashboard' },
      { code: 'equipment:read', name: '查看器材', module: 'equipment' },
      { code: 'equipment:write', name: '维护器材', module: 'equipment' },
      { code: 'inspection:read', name: '查看点检', module: 'inspection' },
      { code: 'inspection:write', name: '提交点检', module: 'inspection' },
      { code: 'issue:read', name: '查看隐患', module: 'issue' },
      { code: 'issue:write', name: '上报/整改隐患', module: 'issue' },
      { code: 'issue:audit', name: '复核关闭隐患', module: 'issue' },
      { code: 'plan:read', name: '查看巡检计划', module: 'plan' },
      { code: 'plan:write', name: '管理巡检计划', module: 'plan' },
      { code: 'report:read', name: '查看报表', module: 'report' },
      { code: 'branding:read', name: '查看品牌白标', module: 'branding' },
      { code: 'branding:update', name: '修改品牌白标', module: 'branding' },
      { code: 'user:read', name: '查看用户', module: 'user' },
      { code: 'user:write', name: '管理用户', module: 'user' },
      { code: 'factory:write', name: '管理厂区', module: 'factory' },
      { code: 'audit:read', name: '查看审计日志', module: 'audit' },
    ];
    for (const p of permDefs) {
      await this.prisma.permission.upsert({ where: { code: p.code }, update: { name: p.name, module: p.module }, create: p });
    }

    // 3. Default Super Admin (only created once; restarts never overwrite changed password)
    let adminCreated = false;
    const existingAdmin = await this.prisma.user.findUnique({ where: { username: env.initAdminUsername } });
    if (!existingAdmin) {
      const passwordHash = await bcrypt.hash(env.initAdminPassword, 10);
      const admin = await this.prisma.user.create({
        data: {
          tenantId: tenant.id,
          username: env.initAdminUsername,
          passwordHash,
          fullName: env.initAdminName,
          primaryRole: 'SUPER_ADMIN',
          isActive: true,
        },
      });
      const superRole = await this.prisma.role.findUnique({ where: { code: 'SUPER_ADMIN' } });
      if (superRole) {
        await this.prisma.userRole.upsert({
          where: { userId_roleId: { userId: admin.id, roleId: superRole.id } },
          update: {},
          create: { userId: admin.id, roleId: superRole.id },
        });
      }
      adminCreated = true;
      this.logger.log(`Initial super admin "${env.initAdminUsername}" created.`);
    }

    // 4. GB 25201 / GA 95 built-in equipment types & checklist templates
    for (const preset of GB_STANDARD_TEMPLATES) {
      const et = await this.prisma.equipmentType.upsert({
        where: { code: preset.code },
        update: { name: preset.name, category: preset.category, defaultShelfLifeYears: preset.defaultShelfLifeYears },
        create: {
          code: preset.code,
          name: preset.name,
          category: preset.category,
          defaultShelfLifeYears: preset.defaultShelfLifeYears,
        },
      });
      for (const item of preset.items) {
        await this.prisma.checklistTemplate.upsert({
          where: { typeId_sortOrder: { typeId: et.id, sortOrder: item.sortOrder } },
          update: {
            itemName: item.itemName,
            inputType: item.inputType,
            unit: item.unit ?? null,
            minValue: item.minValue ?? null,
            maxValue: item.maxValue ?? null,
            isActive: true,
          },
          create: {
            typeId: et.id,
            itemName: item.itemName,
            inputType: item.inputType,
            unit: item.unit ?? null,
            minValue: item.minValue ?? null,
            maxValue: item.maxValue ?? null,
            sortOrder: item.sortOrder,
          },
        });
      }
    }

    // 5. Optional demo factory & samples on fresh install (makes 1Panel deployment rich out of the box)
    let demoSeeded = false;
    const factoryCount = await this.prisma.factory.count();
    if (seedDemoData && factoryCount === 0) {
      const factoryA = await this.prisma.factory.create({
        data: {
          tenantId: tenant.id,
          code: 'FACTORY-A',
          name: 'A厂区',
          address: '示例工业园区 1 号厂房',
          contactName: '李安全',
          contactPhone: '13800000001',
        },
      });
      const loc1 = await this.prisma.location.create({
        data: { factoryId: factoryA.id, code: 'A-1F-MAIN', name: '1号车间东门', level: 'AREA', floorplanX: 0.32, floorplanY: 0.45 },
      });
      const loc2 = await this.prisma.location.create({
        data: { factoryId: factoryA.id, code: 'A-1F-PWR', name: '配电室走廊', level: 'AREA', floorplanX: 0.68, floorplanY: 0.35 },
      });
      const dryPowder = await this.prisma.equipmentType.findUnique({ where: { code: 'DRY_POWDER' } });
      const emergency = await this.prisma.equipmentType.findUnique({ where: { code: 'EMERGENCY_LIGHT' } });
      if (dryPowder && emergency) {
        await this.prisma.equipment.createMany({
          data: [
            {
              code: 'FP-A-0012',
              qrToken: randomUUID(),
              name: '手提式干粉灭火器-001',
              typeId: dryPowder.id,
              factoryId: factoryA.id,
              locationId: loc1.id,
              locationText: 'A厂区 · 1号车间东门',
              specifications: 'MFZ/ABC4',
              productionDate: new Date('2023-06-01'),
              expiryDate: new Date('2033-06-01'),
              nextHydrotestDate: new Date('2028-06-01'),
              status: 'NORMAL',
            },
            {
              code: 'FP-A-0089',
              qrToken: randomUUID(),
              name: '消防应急照明灯-089',
              typeId: emergency.id,
              factoryId: factoryA.id,
              locationId: loc2.id,
              locationText: 'A厂区 · 配电室走廊',
              specifications: 'YY-ZFZD-E5W',
              productionDate: new Date('2020-12-31'),
              expiryDate: new Date('2026-12-31'),
              nextHydrotestDate: new Date('2025-12-31'),
              status: 'NEAR_EXPIRY',
            },
          ],
        });
      }
      demoSeeded = true;
    }

    return { adminCreated, demoSeeded };
  }

  async writeAuditLog(params: {
    userId?: number;
    factoryId?: number;
    action: string;
    resource: string;
    resourceId?: string;
    details?: Record<string, unknown>;
    ipAddress?: string;
    level?: 'DEBUG' | 'INFO' | 'WARN' | 'ERROR';
    status?: string;
  }): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: params.userId,
          factoryId: params.factoryId,
          action: params.action,
          resource: params.resource,
          resourceId: params.resourceId,
          details: (params.details ?? Prisma.JsonNull) as Prisma.InputJsonValue,
          ipAddress: params.ipAddress,
          level: params.level ?? 'INFO',
          status: params.status ?? 'SUCCESS',
        },
      });
    } catch {
      // Audit logging must never break primary request flow
    }
  }
}
