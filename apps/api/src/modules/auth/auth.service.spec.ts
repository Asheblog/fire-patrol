import { AuthService } from './auth.service';

describe('AuthService WeChat bindings', () => {
  const user = { id: 7, username: 'u7', fullName: 'User 7', isActive: true, defaultFactoryId: null };

  function setup(redisOverrides: Record<string, jest.Mock> = {}) {
    const prisma = {
      userOAuthBinding: { findUnique: jest.fn(), upsert: jest.fn(), create: jest.fn(), update: jest.fn() },
      user: { findUnique: jest.fn().mockResolvedValue(user), findUniqueOrThrow: jest.fn().mockResolvedValue({ ...user, factoryAssignments: [], userRoles: [] }), update: jest.fn() },
      userRole: { findMany: jest.fn() },
      userFactory: { findMany: jest.fn() },
    };
    const jwt = { signAsync: jest.fn().mockResolvedValue('token') };
    const redis = { get: jest.fn(), set: jest.fn(), consumeOnce: jest.fn(), ...redisOverrides };
    const service = new AuthService(prisma as never, jwt as never, redis as never);
    return { service, prisma, redis };
  }

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('issues a short-lived one-time bind ticket for an unbound WeChat code without trusting client openid', async () => {
    const { service, prisma, redis } = setup();
    prisma.userOAuthBinding.findUnique.mockResolvedValue(null);
    const result = await service.wechatLogin('dev_openid_abc');
    expect(result).toMatchObject({ bound: false, needsBind: true, ticketExpiresIn: 300 });
    expect((result as never as { bindTicket: string }).bindTicket).toEqual(expect.any(String));
    expect(redis.set).toHaveBeenCalledWith(expect.stringContaining((result as never as { bindTicket: string }).bindTicket), expect.stringContaining('dev_openid_abc'), 300);
    expect(prisma.userOAuthBinding.upsert).not.toHaveBeenCalled();
  });

  it('consumes the bind ticket once and never uses a client-supplied openid for binding', async () => {
    const { service, prisma, redis } = setup({ consumeOnce: jest.fn().mockResolvedValue(JSON.stringify({ openid: 'server-openid', unionid: '' })) });
    prisma.userOAuthBinding.findUnique.mockResolvedValue(null);
    prisma.user.findUnique.mockResolvedValue({ ...user, passwordHash: await require('bcryptjs').hash('secret1', 4) });
    await service.wechatBind({ bindTicket: 'ticket-1234567890', username: 'u7', password: 'secret1', openid: 'attacker-openid' } as never);
    expect(redis.consumeOnce).toHaveBeenCalledWith(expect.stringContaining('ticket-1234567890'));
    expect(prisma.userOAuthBinding.findUnique).toHaveBeenCalledWith(expect.objectContaining({ where: { provider_openid: { provider: 'WECHAT_MP', openid: 'server-openid' } } }));
    expect(prisma.userOAuthBinding.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: 7, provider: 'WECHAT_MP', openid: 'server-openid' }) });
  });

  it('rejects an expired or already consumed bind ticket', async () => {
    const { service, prisma, redis } = setup({ consumeOnce: jest.fn().mockResolvedValue(null) });
    prisma.user.findUnique.mockResolvedValue({ ...user, passwordHash: await require('bcryptjs').hash('secret1', 4) });
    await expect(service.wechatBind({ bindTicket: 'expired-ticket-123456', username: 'u7', password: 'secret1' } as never)).rejects.toThrow(/绑定凭证/);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(redis.consumeOnce).toHaveBeenCalledTimes(1);
  });

  it('refuses to move a WeChat binding onto a different user account', async () => {
    const { service, prisma } = setup({ consumeOnce: jest.fn().mockResolvedValue(JSON.stringify({ openid: 'server-openid', unionid: '' })) });
    prisma.user.findUnique.mockResolvedValue({ ...user, passwordHash: await require('bcryptjs').hash('secret1', 4) });
    prisma.userOAuthBinding.findUnique.mockResolvedValue({ userId: 99, user: { isActive: true } });
    await expect(service.wechatBind({ bindTicket: 'ticket-1234567890', username: 'u7', password: 'secret1' } as never)).rejects.toThrow(/其他/);
    expect(prisma.userOAuthBinding.create).not.toHaveBeenCalled();
  });
});
