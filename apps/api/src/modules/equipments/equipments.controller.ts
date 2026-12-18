import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { EquipmentsService } from './equipments.service';
import { getEnv } from '../../config/env';

@Controller('api')
export class EquipmentsController {
  constructor(private readonly service: EquipmentsService) {}

  @Get('equipment-types')
  listTypes() {
    return this.service.listTypes();
  }

  @RequirePermissions('equipment:write')
  @Post('equipment-types')
  createType(@Body() body: { code: string; name: string; category?: string; defaultShelfLifeYears?: number }) {
    return this.service.createType(body);
  }

  @RequirePermissions('equipment:write')
  @Post('equipment-types/:typeId/templates')
  upsertTemplate(
    @Param('typeId', ParseIntPipe) typeId: number,
    @Body() body: { itemName: string; inputType?: 'PASS_FAIL' | 'NUMBER'; unit?: string; minValue?: number; maxValue?: number; sortOrder?: number },
  ) {
    return this.service.upsertTemplateItem(typeId, body);
  }

  @RequirePermissions('equipment:write')
  @Delete('checklist-templates/:id')
  deleteTemplate(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteTemplateItem(id);
  }

  @Get('equipments')
  list(
    @CurrentUser() user: AuthUserPayload,
    @Query('factoryId') factoryId?: string,
    @Query('typeId') typeId?: string,
    @Query('status') status?: string,
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.service.list(user, {
      factoryId: factoryId ? Number(factoryId) : undefined,
      typeId: typeId ? Number(typeId) : undefined,
      status,
      q,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Get('equipments/by-code/:code')
  findByCode(@CurrentUser() user: AuthUserPayload, @Param('code') code: string) {
    return this.service.findByCodeOrNfc(user, code);
  }

  @Get('equipments/export/excel')
  async exportExcel(@CurrentUser() user: AuthUserPayload, @Query('factoryId') factoryId: string | undefined, @Res() res: Response) {
    const buf = await this.service.exportExcel(user, factoryId ? Number(factoryId) : undefined);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="fire-patrol-equipments.xlsx"');
    res.send(buf);
  }

  @RequirePermissions('equipment:write')
  @Post('equipments/import/excel')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: getEnv().maxUploadMb * 1024 * 1024, files: 1 } }))
  importExcel(@CurrentUser() user: AuthUserPayload, @UploadedFile() file: Express.Multer.File) {
    return this.service.importExcel(user, file.buffer);
  }

  @Get('equipments/:code/qrcode')
  generateQr(@CurrentUser() user: AuthUserPayload, @Param('code') code: string) {
    return this.service.generateQrDataUrl(user, code);
  }

  @RequirePermissions('equipment:write')
  @Post('equipments')
  create(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.service.create(user, body);
  }

  @RequirePermissions('equipment:write')
  @Put('equipments/:id')
  update(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return this.service.update(user, id, body);
  }

  @RequirePermissions('equipment:write')
  @Delete('equipments/:id')
  remove(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.service.remove(user, id);
  }
}
