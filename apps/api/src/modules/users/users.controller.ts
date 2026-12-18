import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { RoleCode } from '@prisma/client';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { UsersService } from './users.service';

@Controller('api')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @RequirePermissions('user:read')
  @Get('users')
  list(@CurrentUser() user: AuthUserPayload) {
    return this.service.list(user);
  }

  @RequirePermissions('user:write')
  @Post('users')
  create(@CurrentUser() user: AuthUserPayload, @Body() body: { username: string; password: string; fullName: string; role?: RoleCode; factoryIds?: number[]; phone?: string }) {
    return this.service.create(user, body);
  }

  @RequirePermissions('user:write')
  @Put('users/:id')
  update(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return this.service.update(user, id, body as never);
  }

  @RequirePermissions('user:read')
  @Get('rbac/roles')
  roles() {
    return this.service.rolesAndPermissions();
  }

  @RequirePermissions('audit:read')
  @Get('audit-logs')
  auditLogs(@CurrentUser() user: AuthUserPayload, @Query('take') take?: string) {
    return this.service.auditLogs(user, take ? Number(take) : 50);
  }
}
