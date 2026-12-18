import { z } from 'zod';
import { BRAND_COLOR_PRESETS, isValidHexColor } from './branding';

export const loginSchema = z.object({
  username: z.string().trim().min(2, '账号至少 2 个字符').max(64),
  password: z.string().min(6, '密码至少 6 位').max(128),
});

export const wechatBindSchema = z.object({
  openid: z.string().min(4).max(128),
  unionid: z.string().max(128).optional(),
  username: z.string().trim().min(2).max(64),
  password: z.string().min(6).max(128),
});

export const equipmentCreateSchema = z.object({
  code: z.string().trim().min(2).max(64),
  name: z.string().trim().min(1).max(128),
  typeId: z.coerce.number().int().positive(),
  factoryId: z.coerce.number().int().positive(),
  locationId: z.coerce.number().int().positive().optional().nullable(),
  locationText: z.string().trim().min(1).max(255),
  specifications: z.string().trim().max(128).optional().nullable(),
  productionDate: z.string().min(4),
  expiryDate: z.string().min(4),
  nfcUid: z.string().trim().max(64).optional().nullable(),
  status: z.enum(['NORMAL', 'ABNORMAL', 'NEAR_EXPIRY', 'EXPIRED', 'SCRAPPED']).optional(),
});

export const checklistResultItemSchema = z.object({
  templateId: z.coerce.number().int().optional(),
  itemName: z.string().min(1),
  result: z.enum(['NORMAL', 'ABNORMAL']),
  note: z.string().max(500).optional().default(''),
  numericValue: z.number().optional(),
  unit: z.string().optional(),
  imageKeys: z.array(z.string()).optional().default([]),
});

export const inspectionSubmitSchema = z.object({
  equipmentCode: z.string().trim().min(1).max(64),
  clientSubmissionId: z.string().uuid().optional(),
  overallResult: z.enum(['NORMAL', 'ABNORMAL']),
  severity: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(),
  description: z.string().max(1000).optional().default(''),
  inspectionImageUrls: z.array(z.string()).min(1, '必须上传现场点检照片'),
  issueImageUrls: z.array(z.string()).optional().default([]),
  checklistResults: z.array(checklistResultItemSchema).min(1, '检查项不能为空'),
  source: z.enum(['MINIPROGRAM', 'H5', 'WEB_MANUAL']).default('H5'),
  geoMeta: z
    .object({
      lat: z.number().optional(),
      lng: z.number().optional(),
      distanceMeters: z.number().optional(),
      channel: z.string().optional(),
      nfcUid: z.string().optional(),
      capturedAt: z.string().optional(),
    })
    .optional(),
});

export const issueRectifySchema = z.object({
  solution: z.string().trim().min(2).max(1000),
  fixedImageUrls: z.array(z.string()).min(1, '整改后必须上传复拍照片'),
});

export const issueAuditSchema = z.object({
  approved: z.boolean(),
  auditNote: z.string().trim().max(500).optional().default(''),
});

export const publicReportSchema = z.object({
  factoryCode: z.string().trim().max(64).optional(),
  factoryId: z.coerce.number().int().positive().optional(),
  locationText: z.string().trim().min(1).max(255),
  description: z.string().trim().min(4).max(1000),
  reporterName: z.string().trim().max(64).optional(),
  reporterPhone: z.string().trim().max(32).optional(),
  imageUrls: z.array(z.string()).optional().default([]),
});

export const brandingUpdateSchema = z.object({
  brandName: z.string().trim().min(1).max(128),
  brandSubtitle: z.string().trim().max(128).optional().default(''),
  brandShortName: z.string().trim().max(64).optional().default(''),
  customDomain: z.string().trim().max(255).optional().default(''),
  copyrightText: z.string().trim().max(255).optional().default(''),
  logoDarkUrl: z.string().max(500).optional().default(''),
  logoLightUrl: z.string().max(500).optional().default(''),
  faviconUrl: z.string().max(500).optional().default(''),
  primaryColor: z
    .string()
    .refine((v) => isValidHexColor(v), { message: '主色必须为 6 位十六进制 HEX 色值，例如 #2563EB' })
    .optional()
    .default(BRAND_COLOR_PRESETS[0].hex),
  sealImageUrl: z.string().max(500).optional().default(''),
  labelFooterText: z.string().max(255).optional().default(''),
  showCompanyLogoOnLabel: z.boolean().optional().default(true),
  enablePdfCoverSeal: z.boolean().optional().default(true),
  hidePoweredBy: z.boolean().optional().default(false),
  enableLoginHeroBanner: z.boolean().optional().default(false),
  supportHotline: z.string().max(64).optional().default(''),
});

export const planCreateSchema = z.object({
  name: z.string().trim().min(2).max(128),
  description: z.string().trim().max(500).optional().default(''),
  factoryId: z.coerce.number().int().positive().nullable().optional(),
  cycleType: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'SPECIAL']),
  scheduleText: z.string().trim().min(2).max(128),
  assigneeId: z.coerce.number().int().positive().nullable().optional(),
  notifyEnabled: z.boolean().optional().default(true),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type EquipmentCreateInput = z.infer<typeof equipmentCreateSchema>;
export type InspectionSubmitInput = z.infer<typeof inspectionSubmitSchema>;
export type BrandingUpdateInput = z.infer<typeof brandingUpdateSchema>;
export type PublicReportInput = z.infer<typeof publicReportSchema>;
