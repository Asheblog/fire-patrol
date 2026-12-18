import { Body, Controller, Get, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { IssuesService } from './issues.service';

@Controller('api')
export class IssuesController {
  constructor(private readonly service: IssuesService) {}

  @RequirePermissions('issue:read')
  @Get('issues')
  list(
    @CurrentUser() user: AuthUserPayload,
    @Query('status') status?: string,
    @Query('factoryId') factoryId?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.service.list(user, {
      status,
      factoryId: factoryId ? Number(factoryId) : undefined,
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    });
  }

  @Public()
  @Post('public/report')
  publicReport(@Body() body: unknown) {
    return this.service.publicReport(body);
  }

  @RequirePermissions('issue:read')
  @Get('issues/:id')
  getOne(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.service.getOne(user, id);
  }

  @RequirePermissions('issue:write')
  @Post('issues')
  quickCreate(
    @CurrentUser() user: AuthUserPayload,
    @Body() body: { equipmentCode: string; description: string; severity?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'; issuePhotos?: string[] },
  ) {
    return this.service.quickCreate(user, body);
  }

  @RequirePermissions('issue:write')
  @Post('issues/:id/start')
  startRectify(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.service.startRectify(user, id);
  }

  @RequirePermissions('issue:write')
  @Post('issues/:id/rectify')
  rectify(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.service.rectify(user, id, body);
  }

  @RequirePermissions('issue:audit')
  @Post('issues/:id/audit')
  audit(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    return this.service.audit(user, id, body);
  }
}
