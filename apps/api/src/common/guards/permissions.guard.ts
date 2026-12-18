import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleCode } from '@prisma/client';
import { PERMISSIONS_KEY } from '../decorators/auth.decorators';
import { AuthUserPayload } from '../utils/factory-scope';

const ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  [RoleCode.SUPER_ADMIN]: ['*'],
  [RoleCode.FACTORY_ADMIN]: [
    'dashboard:read',
    'equipment:read',
    'equipment:write',
    'inspection:read',
    'inspection:write',
    'issue:read',
    'issue:write',
    'issue:audit',
    'plan:read',
    'plan:write',
    'report:read',
    'user:read',
    'branding:read',
  ],
  [RoleCode.INSPECTOR]: ['dashboard:read', 'equipment:read', 'inspection:read', 'inspection:write', 'issue:read', 'issue:write', 'plan:read', 'report:read'],
  [RoleCode.RECTIFIER]: ['dashboard:read', 'equipment:read', 'issue:read', 'issue:write', 'plan:read'],
  [RoleCode.AUDITOR]: ['dashboard:read', 'equipment:read', 'inspection:read', 'issue:read', 'issue:audit', 'report:read', 'audit:read'],
};

export function hasPermission(role: RoleCode, extraPermissions: string[] | undefined, required: string): boolean {
  if (role === RoleCode.SUPER_ADMIN) return true;
  if (extraPermissions?.includes('*') || extraPermissions?.includes(required)) return true;
  return (ROLE_PERMISSIONS[role] || []).includes(required);
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthUserPayload | undefined;
    if (!user) throw new ForbiddenException('无权访问');

    for (const perm of required) {
      if (!hasPermission(user.role, user.permissions, perm)) {
        throw new ForbiddenException(`缺少权限: ${perm}`);
      }
    }
    return true;
  }
}
