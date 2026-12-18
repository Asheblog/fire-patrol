import { Body, Controller, Get, Post, Put, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { BrandingService } from './branding.service';
import { getEnv } from '../../config/env';

@Controller()
export class BrandingController {
  constructor(private readonly brandingService: BrandingService) {}

  @Public()
  @Get('api/public/branding')
  getPublicBranding() {
    return this.brandingService.getBranding();
  }

  @Get('api/branding')
  getAdminBranding() {
    return this.brandingService.getBranding();
  }

  @RequirePermissions('branding:update')
  @Put('api/branding')
  updateBranding(@Body() body: unknown) {
    return this.brandingService.updateBranding(body);
  }

  @RequirePermissions('branding:update')
  @Post('api/branding/upload')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: getEnv().maxUploadMb * 1024 * 1024, files: 1 } }))
  uploadAsset(@UploadedFile() file: Express.Multer.File) {
    return this.brandingService.uploadBrandAsset(file);
  }
}
