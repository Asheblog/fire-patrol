import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, RoleCode } from '@prisma/client';
import axios from 'axios';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { loginSchema } from '@fire-patrol/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { getEnv } from '../../config/env';
import { AuthUserPayload } from '../../common/utils/factory-scope';

const wechatBindInputSchema = z.object({
  bindTicket: z.string().min(16).max(128),
  username: z.string().trim().min(2).max(64),
  password: z.string().min(6).max(128),
});

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
  ) {}

  private async buildUserPayload(userId: number): Promise<AuthUserPayload> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        factoryAssignments: true,
        userRoles: {
          where: { role: { isActive: true } },
          include: { role: { include: { rolePermissions: { where: { permission: { isActive: true } }, include: { permission: true } } } } },
        },
      },
    });
    if (!user.isActive) throw new UnauthorizedException('账号不存在或已停用');
    const factoryIds = user.factoryAssignments.map((f) => f.factoryId);
    if (user.defaultFactoryId && !factoryIds.includes(user.defaultFactoryId)) {
      factoryIds.push(user.defaultFactoryId);
    }
    const extraPermissions = Array.from(
      new Set(user.userRoles.filter((ur) => ur.role.isActive).flatMap((ur) => ur.role.rolePermissions.map((rp) => rp.permission.code))),
    );
    return {
      sub: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.primaryRole,
      factoryIds,
      defaultFactoryId: user.defaultFactoryId,
      permissions: extraPermissions,
    };
  }

  private async issueTokens(payload: AuthUserPayload): Promise<{ accessToken: string; refreshToken: string; user: AuthUserPayload }> {
    const env = getEnv();
    const jti = randomUUID();
    const accessToken = await this.jwtService.signAsync(payload, {
      secret: env.jwtSecret,
      expiresIn: env.jwtExpiresIn as never,
    });
    const refreshToken = await this.jwtService.signAsync(
      { ...payload, type: 'refresh', jti },
      { secret: env.jwtRefreshSecret, expiresIn: env.jwtRefreshExpiresIn as never },
    );
    return { accessToken, refreshToken, user: payload };
  }

  async login(input: { username: string; password: string }) {
    const parsed = loginSchema.parse(input);
    const user = await this.prisma.user.findUnique({ where: { username: parsed.username } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('账号不存在或已停用');
    }
    const ok = await bcrypt.compare(parsed.password, user.passwordHash);
    if (!ok) {
      throw new UnauthorizedException('用户名或密码错误');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const payload = await this.buildUserPayload(user.id);
    return this.issueTokens(payload);
  }

  async refresh(refreshToken: string) {
    if (!refreshToken) throw new UnauthorizedException('缺少刷新令牌');
    const env = getEnv();
    try {
      const decoded = await this.jwtService.verifyAsync<AuthUserPayload & { type?: string; jti?: string; exp?: number }>(refreshToken, {
        secret: env.jwtRefreshSecret,
      });
      if (decoded.type !== 'refresh' || !decoded.jti) throw new UnauthorizedException('刷新令牌无效');
      const ttl = Math.max(60, (decoded.exp || Math.floor(Date.now() / 1000) + 30 * 24 * 3600) - Math.floor(Date.now() / 1000));
      const claimed = await this.redis.claimOnce(`bl:${refreshToken}`, '1', ttl);
      if (!claimed) throw new UnauthorizedException('令牌已注销或已使用');
      const payload = await this.buildUserPayload(decoded.sub);
      return this.issueTokens(payload);
    } catch {
      throw new UnauthorizedException('刷新令牌无效或已过期');
    }
  }

  async logout(refreshToken?: string): Promise<{ ok: boolean }> {
    if (refreshToken) {
      await this.redis.set(`bl:${refreshToken}`, '1', 30 * 24 * 3600);
    }
    return { ok: true };
  }

  async wechatLogin(code?: string) {
    const env = getEnv();
    if (!code || typeof code !== 'string') throw new BadRequestException('缺少微信登录凭证');
    let openid = '';
    let unionidResolved = '';

    if (env.wechatAppId && env.wechatAppSecret) {
      const resp = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
        params: {
          appid: env.wechatAppId,
          secret: env.wechatAppSecret,
          js_code: code,
          grant_type: 'authorization_code',
        },
        timeout: 8000,
      });
      if (resp.data?.errcode) {
        throw new BadRequestException(`微信登录失败: ${resp.data.errmsg || resp.data.errcode}`);
      }
      openid = resp.data.openid || '';
      unionidResolved = resp.data.unionid || unionidResolved;
    } else if (env.nodeEnv !== 'production' && code.startsWith('dev_openid_')) {
      openid = code;
    } else {
      throw new BadRequestException('服务端尚未配置 WECHAT_APP_ID / WECHAT_APP_SECRET');
    }

    if (!openid) {
      throw new BadRequestException('缺少微信登录凭证');
    }

    const binding = await this.prisma.userOAuthBinding.findUnique({
      where: { provider_openid: { provider: 'WECHAT_MP', openid } },
      include: { user: true },
    });
    if (!binding || !binding.user.isActive) {
      const bindTicket = randomUUID().replace(/-/g, '');
      await this.redis.set(`wx:bind:${bindTicket}`, JSON.stringify({ openid, unionid: unionidResolved }), 300);
      return { bound: false, needsBind: true, bindTicket, ticketExpiresIn: 300 };
    }

    const payload = await this.buildUserPayload(binding.userId);
    const tokens = await this.issueTokens(payload);
    return { bound: true, openid, ...tokens };
  }

  async wechatBind(input: { bindTicket: string; username: string; password: string }) {
    const parsed = wechatBindInputSchema.parse(input);
    const user = await this.prisma.user.findUnique({ where: { username: parsed.username } });
    if (!user || !user.isActive) {
      throw new UnauthorizedException('系统工号不存在或已停用');
    }
    const ok = await bcrypt.compare(parsed.password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('工号密码错误');

    const ticketRaw = await this.redis.consumeOnce(`wx:bind:${parsed.bindTicket}`);
    if (!ticketRaw) throw new UnauthorizedException('绑定凭证无效或已过期，请重新扫码登录');
    let ticket: { openid?: string; unionid?: string };
    try {
      ticket = JSON.parse(ticketRaw);
    } catch {
      throw new UnauthorizedException('绑定凭证无效，请重新扫码登录');
    }
    if (!ticket.openid) throw new UnauthorizedException('绑定凭证无效，请重新扫码登录');
    const providerOpenid = { provider: 'WECHAT_MP' as const, openid: ticket.openid };
    const existing = await this.prisma.userOAuthBinding.findUnique({ where: { provider_openid: providerOpenid } });
    if (existing && existing.userId !== user.id) {
      throw new BadRequestException('该微信已绑定其他系统账号，请先解绑后再试');
    }
    try {
      if (existing) {
        await this.prisma.userOAuthBinding.update({ where: { provider_openid: providerOpenid }, data: { unionid: ticket.unionid || null } });
      } else {
        await this.prisma.userOAuthBinding.create({ data: { userId: user.id, ...providerOpenid, unionid: ticket.unionid || null } });
      }
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new BadRequestException('该微信已绑定其他系统账号，请先解绑后再试');
      }
      throw err;
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const payload = await this.buildUserPayload(user.id);
    const tokens = await this.issueTokens(payload);
    return { bound: true, ...tokens };
  }

  async wechatUnbind(userId: number) {
    await this.prisma.userOAuthBinding.deleteMany({ where: { userId, provider: 'WECHAT_MP' } });
    return { ok: true };
  }

  async getMe(userId: number) {
    const payload = await this.buildUserPayload(userId);
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        fullName: true,
        phone: true,
        primaryRole: true,
        defaultFactoryId: true,
        lastLoginAt: true,
        factoryAssignments: { include: { factory: { select: { id: true, code: true, name: true } } } },
      },
    });
    return { ...payload, profile: user };
  }

  async changePassword(userId: number, oldPassword: string, newPassword: string) {
    if (!newPassword || newPassword.length < 6) {
      throw new BadRequestException('新密码长度不能少于 6 位');
    }
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const ok = await bcrypt.compare(oldPassword, user.passwordHash);
    if (!ok) throw new BadRequestException('原密码不正确');
    const hash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash: hash } });
    return { ok: true };
  }

  async findUserRoleLabel(role: RoleCode): Promise<string> {
    const map: Record<RoleCode, string> = {
      SUPER_ADMIN: '超级管理员',
      FACTORY_ADMIN: '厂区管理员',
      INSPECTOR: '点检员',
      RECTIFIER: '整改专员',
      AUDITOR: '复核员',
    };
    return map[role];
  }
}
