export interface AppEnv {
  nodeEnv: string;
  port: number;
  publicBaseUrl: string;
  databaseUrl: string;
  redisUrl: string;
  jwtSecret: string;
  jwtRefreshSecret: string;
  jwtExpiresIn: string;
  jwtRefreshExpiresIn: string;
  initAdminUsername: string;
  initAdminPassword: string;
  initAdminName: string;
  initBrandName: string;
  initBrandSubtitle: string;
  initBrandShortName: string;
  initPrimaryColor: string;
  autoSeed: boolean;
  seedDemoData: boolean;
  uploadDir: string;
  maxUploadMb: number;
  wechatAppId: string;
  wechatAppSecret: string;
  wechatSubscribeTemplateId: string;
  wecomWebhookUrl: string;
  enableSwagger: boolean;
}

function bool(v: string | undefined, fallback: boolean): boolean {
  if (v === undefined || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

const DEV_JWT_SECRET = 'fire-patrol-dev-jwt-secret-change-me-in-production';
const DEV_JWT_REFRESH_SECRET = 'fire-patrol-dev-refresh-secret-change-me';
const DEV_ADMIN_PASSWORD = 'FirePatrol@2026';

export function getEnv(): AppEnv {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const jwtSecret = process.env.JWT_SECRET || DEV_JWT_SECRET;
  const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET || DEV_JWT_REFRESH_SECRET;
  const initAdminPassword = process.env.INIT_ADMIN_PASSWORD || DEV_ADMIN_PASSWORD;
  if (nodeEnv === 'production') {
    if (!process.env.JWT_SECRET || jwtSecret === DEV_JWT_SECRET || jwtSecret.length < 32) {
      throw new Error('Production requires a strong explicit JWT_SECRET (at least 32 characters)');
    }
    if (!process.env.JWT_REFRESH_SECRET || jwtRefreshSecret === DEV_JWT_REFRESH_SECRET || jwtRefreshSecret.length < 32) {
      throw new Error('Production requires a strong explicit JWT_REFRESH_SECRET (at least 32 characters)');
    }
    if (!process.env.INIT_ADMIN_PASSWORD || initAdminPassword === DEV_ADMIN_PASSWORD || initAdminPassword.length < 8) {
      throw new Error('Production requires an explicit INIT_ADMIN_PASSWORD (at least 8 characters)');
    }
  }
  return {
    nodeEnv,
    port: Number(process.env.PORT || 3001),
    publicBaseUrl: (process.env.PUBLIC_BASE_URL || 'http://localhost:3001').replace(/\/+$/, ''),
    databaseUrl: process.env.DATABASE_URL || 'postgresql://firepatrol:firepatrol@localhost:5432/firepatrol?schema=public',
    redisUrl: process.env.REDIS_URL || '',
    jwtSecret,
    jwtRefreshSecret,
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    initAdminUsername: (process.env.INIT_ADMIN_USERNAME || 'admin').trim(),
    initAdminPassword,
    initAdminName: process.env.INIT_ADMIN_NAME || '系统管理员',
    initBrandName: process.env.INIT_BRAND_NAME || 'FirePatrol',
    initBrandSubtitle: process.env.INIT_BRAND_SUBTITLE || '消防巡检中枢',
    initBrandShortName: process.env.INIT_BRAND_SHORT_NAME || '示例科技',
    initPrimaryColor: process.env.INIT_PRIMARY_COLOR || '#2563EB',
    autoSeed: bool(process.env.AUTO_SEED, true),
    seedDemoData: bool(process.env.SEED_DEMO_DATA, true),
    uploadDir: process.env.UPLOAD_DIR || './storage/uploads',
    maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 10),
    wechatAppId: process.env.WECHAT_APP_ID || '',
    wechatAppSecret: process.env.WECHAT_APP_SECRET || '',
    wechatSubscribeTemplateId: process.env.WECHAT_SUBSCRIBE_TEMPLATE_ID || '',
    wecomWebhookUrl: process.env.WECOM_WEBHOOK_URL || '',
    enableSwagger: bool(process.env.ENABLE_SWAGGER, nodeEnv !== 'production'),
  };
}
