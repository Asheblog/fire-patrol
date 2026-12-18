import { getEnv } from './env';

describe('getEnv production secrets boundary', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
  });

  it('refuses to start production with built-in JWT or initial admin secrets', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    delete process.env.JWT_REFRESH_SECRET;
    delete process.env.INIT_ADMIN_PASSWORD;
    expect(() => getEnv()).toThrow(/JWT_SECRET/);
  });

  it('accepts production with strong explicit secrets', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'a'.repeat(48);
    process.env.JWT_REFRESH_SECRET = 'b'.repeat(48);
    process.env.INIT_ADMIN_PASSWORD = 'StrongAdmin#2026';
    expect(getEnv().jwtSecret).toBe('a'.repeat(48));
  });
});
