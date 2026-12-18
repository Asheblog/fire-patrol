import { RoleCode } from '@prisma/client';

export interface AuthUserPayload {
  sub: number;
  username: string;
  fullName: string;
  role: RoleCode;
  factoryIds: number[];
  defaultFactoryId?: number | null;
  permissions?: string[];
}

/**
 * 厂区数据范围隔离工具：
 * - SUPER_ADMIN 可查看全部厂区数据
 * - 其他角色严格限制在 user.factoryIds 内
 */
export function canAccessFactory(user: Pick<AuthUserPayload, 'role' | 'factoryIds'>, factoryId: number | null | undefined): boolean {
  if (user.role === RoleCode.SUPER_ADMIN) return true;
  if (!factoryId) return false;
  return user.factoryIds.includes(factoryId);
}

export function buildFactoryWhere(user: Pick<AuthUserPayload, 'role' | 'factoryIds'>): { factoryId?: { in: number[] } } {
  if (user.role === RoleCode.SUPER_ADMIN) return {};
  return { factoryId: { in: user.factoryIds.length > 0 ? user.factoryIds : [-1] } };
}

export function resolveScopedFactoryIds(user: Pick<AuthUserPayload, 'role' | 'factoryIds'>, requestedFactoryId?: number): number[] | undefined {
  if (user.role === RoleCode.SUPER_ADMIN) {
    return typeof requestedFactoryId === 'number' && Number.isFinite(requestedFactoryId) ? [requestedFactoryId] : undefined;
  }
  if (typeof requestedFactoryId === 'number' && Number.isFinite(requestedFactoryId)) {
    return user.factoryIds.includes(requestedFactoryId) ? [requestedFactoryId] : [-1];
  }
  return user.factoryIds.length > 0 ? user.factoryIds : [-1];
}
