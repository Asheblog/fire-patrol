import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { FactoriesService } from './factories.service';

@Controller('api')
export class FactoriesController {
  constructor(private readonly service: FactoriesService) {}

  @Get('factories')
  listFactories(@CurrentUser() user: AuthUserPayload) {
    return this.service.listFactories(user);
  }

  @RequirePermissions('factory:write')
  @Post('factories')
  createFactory(@CurrentUser() user: AuthUserPayload, @Body() body: { code: string; name: string; address?: string; contactName?: string; contactPhone?: string }) {
    return this.service.createFactory(user, body);
  }

  @RequirePermissions('factory:write')
  @Put('factories/:id')
  updateFactory(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return this.service.updateFactory(user, id, body);
  }

  @Get('locations')
  listLocations(@CurrentUser() user: AuthUserPayload, @Query('factoryId') factoryId?: string) {
    return this.service.listLocations(user, factoryId ? Number(factoryId) : undefined);
  }

  @RequirePermissions('factory:write')
  @Post('locations')
  createLocation(@CurrentUser() user: AuthUserPayload, @Body() body: { factoryId: number; name: string; code: string; level?: string; parentId?: number; floorplanX?: number; floorplanY?: number }) {
    return this.service.createLocation(user, body);
  }

  @RequirePermissions('factory:write')
  @Delete('locations/:id')
  deleteLocation(@CurrentUser() user: AuthUserPayload, @Param('id', ParseIntPipe) id: number) {
    return this.service.deleteLocation(user, id);
  }
}
