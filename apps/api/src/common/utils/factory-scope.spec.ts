import { canAccessFactory, resolveScopedFactoryIds, buildFactoryWhere } from './factory-scope';

describe('factory-scope isolation', () => {
  it('allows SUPER_ADMIN to access any factory and see all data', () => {
    const admin = { role: 'SUPER_ADMIN' as const, factoryIds: [] };
    expect(canAccessFactory(admin, 99)).toBe(true);
    expect(buildFactoryWhere(admin)).toEqual({});
    expect(resolveScopedFactoryIds(admin)).toBeUndefined();
    expect(resolveScopedFactoryIds(admin, 3)).toEqual([3]);
  });

  it('restricts FACTORY_ADMIN / INSPECTOR to their assigned factories only', () => {
    const user = { role: 'FACTORY_ADMIN' as const, factoryIds: [1, 2] };
    expect(canAccessFactory(user, 1)).toBe(true);
    expect(canAccessFactory(user, 3)).toBe(false);
    expect(buildFactoryWhere(user)).toEqual({ factoryId: { in: [1, 2] } });
    expect(resolveScopedFactoryIds(user, 3)).toEqual([-1]);
    expect(resolveScopedFactoryIds(user)).toEqual([1, 2]);
  });

  it('never treats a missing factory as globally accessible for non-admin roles', () => {
    const user = { role: 'FACTORY_ADMIN' as const, factoryIds: [1] };
    expect(canAccessFactory(user, null)).toBe(false);
    expect(canAccessFactory(user, undefined)).toBe(false);
  });
});
