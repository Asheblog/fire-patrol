import { Body, Controller, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { PlansService } from './plans.service';

@Controller('api')
export class PlansController {
  constructor(private readonly service: PlansService) {}

  @Get('plans')
  list(@CurrentUser() user: AuthUserPayload) {
    return this.service.list(user);
  }

  @RequirePermissions('plan:write')
  @Post('plans')
  create(@CurrentUser() user: AuthUserPayload, @Body() body: unknown) {
    return this.service.create(user, body);
  }

  @RequirePermissions('plan:write')
  @Put('plans/:id')
  update(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return this.service.update(user, id, body);
  }

  @RequirePermissions('plan:write')
  @Post('plans/:id/generate-tasks')
  generateTasks(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.service.generateTasks(user, id);
  }

  @Get('plans/tasks/my')
  myTasks(@CurrentUser() user: AuthUserPayload, @Query('factoryId') factoryId?: string) {
    return this.service.myTasks(user, factoryId ? Number(factoryId) : undefined);
  }
}
