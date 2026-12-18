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

export function getEnv(): AppEnv {
  const nodeEnv = process.env.NODE_ENV || 'development';
  return {
    nodeEnv,
    port: Number(process.env.PORT || 3001),
    publicBaseUrl: (process.env.PUBLIC_BASE_URL || 'http://localhost:3001').replace(/\/+$/, ''),
    databaseUrl: process.env.DATABASE_URL || 'postgresql://firepatrol:firepatrol@localhost:5432/firepatrol?schema=public',
    redisUrl: process.env.REDIS_URL || '',
    jwtSecret: process.env.JWT_SECRET || 'fire-patrol-dev-jwt-secret-change-me-in-production',
    jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'fire-patrol-dev-refresh-secret-change-me',
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || '2h',
    jwtRefreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    initAdminUsername: (process.env.INIT_ADMIN_USERNAME || 'admin').trim(),
    initAdminPassword: process.env.INIT_ADMIN_PASSWORD || 'FirePatrol@2026',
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
