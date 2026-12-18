import { BrandingService } from './branding.service';

describe('BrandingService default tenant initialization', () => {
  it('uses an idempotent upsert so concurrent first reads do not fail with unique violation', async () => {
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 1, branding: null }) },
      tenantBranding: {
        upsert: jest.fn().mockResolvedValue({
          tenantId: 1, brandName: 'B', brandSubtitle: 'S', brandShortName: 'X', copyrightText: 'C', primaryColor: '#2563EB', labelFooterText: 'L',
        }),
        create: jest.fn(),
      },
    };
    const service = new BrandingService(prisma as never, {} as never);
    const result = await service.getBranding();
    expect(result.brandName).toBe('B');
    expect(prisma.tenantBranding.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.tenantBranding.create).not.toHaveBeenCalled();
  });
});
