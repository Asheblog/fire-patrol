import { ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { CanActivate } from '@nestjs/common';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';
import { AuthUserPayload } from '../utils/factory-scope';
import { getEnv } from '../../config/env';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const authHeader: string = req.headers?.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
      throw new UnauthorizedException('请先登录后再访问');
    }
    try {
      const env = getEnv();
      const payload = this.jwtService.verify<AuthUserPayload>(token, { secret: env.jwtSecret });
      req.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('登录已过期或凭证无效，请重新登录');
    }
  }
}
