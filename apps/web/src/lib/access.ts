export type Role = 'SUPER_ADMIN' | 'FACTORY_ADMIN' | 'INSPECTOR' | 'RECTIFIER' | 'AUDITOR';

// 与 apps/api/src/common/guards/permissions.guard.ts 的 ROLE_PERMISSIONS 保持一致。
const ROLE_PERMISSIONS: Record<Role, string[]> = {
  SUPER_ADMIN: ['*'],
  FACTORY_ADMIN: ['dashboard:read', 'equipment:read', 'equipment:write', 'inspection:read', 'inspection:write', 'issue:read', 'issue:write', 'issue:audit', 'plan:read', 'plan:write', 'report:read', 'user:read', 'branding:read'],
  INSPECTOR: ['dashboard:read', 'equipment:read', 'inspection:read', 'inspection:write', 'issue:read', 'issue:write', 'plan:read', 'report:read'],
  RECTIFIER: ['dashboard:read', 'equipment:read', 'issue:read', 'issue:write', 'plan:read'],
  AUDITOR: ['dashboard:read', 'equipment:read', 'inspection:read', 'issue:read', 'issue:audit', 'report:read', 'audit:read'],
};

export function hasPermission(user: { role?: string; permissions?: string[] } | null | undefined, required: string): boolean {
  if (!user?.role || !(user.role in ROLE_PERMISSIONS)) return false;
  if (user.role === 'SUPER_ADMIN') return true;
  if (user.permissions?.includes('*') || user.permissions?.includes(required)) return true;
  return ROLE_PERMISSIONS[user.role as Role].includes(required);
}

export function canAccessPath(user: { role?: string; permissions?: string[] } | null | undefined, pathname: string): boolean {
  if (pathname === '/settings') return hasPermission(user, 'branding:read');
  if (pathname === '/users') return hasPermission(user, 'user:read');
  if (pathname === '/reports' || pathname === '/inspections') return hasPermission(user, 'report:read') || hasPermission(user, 'inspection:read');
  return true;
}
