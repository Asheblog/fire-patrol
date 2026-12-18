import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { InspectionsService } from './inspections.service';

@Controller('api/inspections')
export class InspectionsController {
  constructor(private readonly service: InspectionsService) {}

  @RequirePermissions('inspection:write')
  @Post()
  submit(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.service.submit(user, body);
  }

  @RequirePermissions('inspection:write')
  @Post('batch-sync')
  batchSync(@CurrentUser() user: AuthUserPayload, @Body() body: { items: unknown[] }) {
    return this.service.batchSync(user, body?.items || []);
  }

  @RequirePermissions('inspection:read')
  @Get()
  list(
    @CurrentUser() user: AuthUserPayload,
    @Query('factoryId') factoryId?: string,
    @Query('result') result?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.service.list(user, {
      factoryId: factoryId ? Number(factoryId) : undefined,
      result,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @RequirePermissions('inspection:read')
  @Get(':id')
  getOne(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.service.getOne(user, id);
  }
}
