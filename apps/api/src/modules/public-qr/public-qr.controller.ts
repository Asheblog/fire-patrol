import { Controller, Get, Param, Post, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { parseQrPayload } from '@fire-patrol/shared';
import { Public } from '../../common/decorators/auth.decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { StorageService } from '../../storage/storage.service';
import { getEnv } from '../../config/env';

@Controller()
export class PublicQrController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly storage: StorageService,
  ) {}

  /**
   * 统一码落地入口：
   * - 微信客户端扫码通过公众平台配置直接唤起小程序
   * - 普通手机浏览器扫码访问 /q/:code 时 302 到 /m/inspection/:code
   */
  @Public()
  @Get('q/:code')
  resolveUnifiedQr(@Param('code') rawCode: string, @Res() res: Response) {
    const code = parseQrPayload(rawCode);
    res.redirect(302, `/m/inspection/${encodeURIComponent(code)}`);
  }

  @Public()
  @Get('status')
  async status() {
    let dbOk = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    const redisMode = await this.redis.ping();
    return { ok: dbOk, service: 'fire-patrol-api', version: '2.0.0', db: dbOk ? 'ok' : 'error', cache: redisMode };
  }

  @Public()
  @Get('api/health')
  async apiHealth() {
    return this.status();
  }

  @Post('api/uploads/image')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: getEnv().maxUploadMb * 1024 * 1024, files: 1 } }))
  uploadImage(@UploadedFile() file: Express.Multer.File) {
    return this.storage.saveImage(file, 'inspections');
  }

  @Public()
  @Get('api/public/config')
  publicConfig() {
    const env = getEnv();
    return {
      publicBaseUrl: env.publicBaseUrl,
      wechatMiniProgramEnabled: Boolean(env.wechatAppId),
      wechatSubscribeTemplateId: env.wechatSubscribeTemplateId || '',
    };
  }
}
