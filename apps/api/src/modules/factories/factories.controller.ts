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
  createFactory(@Body() body: { code: string; name: string; address?: string; contactName?: string; contactPhone?: string }) {
    return this.service.createFactory(body);
  }

  @RequirePermissions('factory:write')
  @Put('factories/:id')
  updateFactory(@Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return this.service.updateFactory(id, body);
  }

  @Get('locations')
  listLocations(@CurrentUser() user: AuthUserPayload, @Query('factoryId') factoryId?: string) {
    return this.service.listLocations(user, factoryId ? Number(factoryId) : undefined);
  }

  @RequirePermissions('factory:write')
  @Post('locations')
  createLocation(@Body() body: { factoryId: number; name: string; code: string; level?: string; parentId?: number; floorplanX?: number; floorplanY?: number }) {
    return this.service.createLocation(body);
  }

  @RequirePermissions('factory:write')
  @Delete('locations/:id')
  deleteLocation(@Param('id', ParseIntPipe) id: number) {
    return this.service.deleteLocation(id);
  }
}
