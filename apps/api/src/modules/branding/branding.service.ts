import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { brandingUpdateSchema, DEFAULT_BRANDING, normalizeHexColor } from '@fire-patrol/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../../storage/storage.service';

@Injectable()
export class BrandingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  async getBranding() {
    const tenant = await this.prisma.tenant.findUnique({ where: { slug: 'default' }, include: { branding: true } });
    if (!tenant) {
      return { tenantId: 1, ...DEFAULT_BRANDING };
    }
    if (!tenant.branding) {
      const created = await this.prisma.tenantBranding.upsert({
        where: { tenantId: tenant.id },
        update: {},
        create: {
          tenantId: tenant.id,
          brandName: DEFAULT_BRANDING.brandName,
          brandSubtitle: DEFAULT_BRANDING.brandSubtitle,
          brandShortName: DEFAULT_BRANDING.brandShortName,
          primaryColor: DEFAULT_BRANDING.primaryColor,
        },
      });
      return this.serialize(created);
    }
    return this.serialize(tenant.branding);
  }

  private serialize(b: Record<string, unknown>) {
    return {
      tenantId: b.tenantId,
      brandName: b.brandName,
      brandSubtitle: b.brandSubtitle,
      brandShortName: b.brandShortName,
      customDomain: b.customDomain || '',
      copyrightText: b.copyrightText,
      logoDarkUrl: b.logoDarkUrl || '',
      logoLightUrl: b.logoLightUrl || '',
      faviconUrl: b.faviconUrl || '',
      primaryColor: b.primaryColor,
      sealImageUrl: b.sealImageUrl || '',
      labelFooterText: b.labelFooterText,
      showCompanyLogoOnLabel: Boolean(b.showCompanyLogoOnLabel),
      enablePdfCoverSeal: Boolean(b.enablePdfCoverSeal),
      hidePoweredBy: Boolean(b.hidePoweredBy),
      enableLoginHeroBanner: Boolean(b.enableLoginHeroBanner),
      supportHotline: b.supportHotline || '',
    };
  }

  async updateBranding(rawInput: unknown) {
    const input = brandingUpdateSchema.parse(rawInput);
    const tenant = await this.prisma.tenant.upsert({
      where: { slug: 'default' },
      update: {},
      create: { slug: 'default', name: input.brandName || 'FirePatrol' },
    });
    const primaryColor = normalizeHexColor(input.primaryColor, DEFAULT_BRANDING.primaryColor);
    const data = {
      brandName: input.brandName,
      brandSubtitle: input.brandSubtitle || '',
      brandShortName: input.brandShortName || '',
      customDomain: input.customDomain || null,
      copyrightText: input.copyrightText || '',
      logoDarkUrl: input.logoDarkUrl || null,
      logoLightUrl: input.logoLightUrl || null,
      faviconUrl: input.faviconUrl || null,
      primaryColor,
      sealImageUrl: input.sealImageUrl || null,
      labelFooterText: input.labelFooterText || DEFAULT_BRANDING.labelFooterText,
      showCompanyLogoOnLabel: input.showCompanyLogoOnLabel,
      enablePdfCoverSeal: input.enablePdfCoverSeal,
      hidePoweredBy: input.hidePoweredBy,
      enableLoginHeroBanner: input.enableLoginHeroBanner,
      supportHotline: input.supportHotline || null,
    };
    const saved = await this.prisma.tenantBranding.upsert({
      where: { tenantId: tenant.id },
      update: data,
      create: { tenantId: tenant.id, ...data },
    });
    return this.serialize(saved);
  }

  async uploadBrandAsset(file: Express.Multer.File) {
    if (!file) throw new BadRequestException('请选择要上传的品牌图片');
    const saved = this.storage.saveImage(file, 'branding');
    return { url: saved.url, key: saved.key };
  }
}
