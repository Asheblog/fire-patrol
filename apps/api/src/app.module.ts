import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaService } from './prisma/prisma.service';
import { BootstrapService } from './prisma/bootstrap.service';
import { RedisService } from './redis/redis.service';
import { StorageService } from './storage/storage.service';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { getEnv } from './config/env';

import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { BrandingController } from './modules/branding/branding.controller';
import { BrandingService } from './modules/branding/branding.service';
import { FactoriesController } from './modules/factories/factories.controller';
import { FactoriesService } from './modules/factories/factories.service';
import { EquipmentsController } from './modules/equipments/equipments.controller';
import { EquipmentsService } from './modules/equipments/equipments.service';
import { PlansController } from './modules/plans/plans.controller';
import { PlansService } from './modules/plans/plans.service';
import { NotificationsService } from './modules/notifications/notifications.service';
import { InspectionsController } from './modules/inspections/inspections.controller';
import { InspectionsService } from './modules/inspections/inspections.service';
import { IssuesController } from './modules/issues/issues.controller';
import { IssuesService } from './modules/issues/issues.service';
import { ReportsController } from './modules/reports/reports.controller';
import { ReportsService } from './modules/reports/reports.service';
import { UsersController } from './modules/users/users.controller';
import { UsersService } from './modules/users/users.service';
import { PublicQrController } from './modules/public-qr/public-qr.controller';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    JwtModule.register({
      secret: getEnv().jwtSecret,
      signOptions: { expiresIn: getEnv().jwtExpiresIn as never },
    }),
  ],
  controllers: [
    PublicQrController,
    AuthController,
    BrandingController,
    FactoriesController,
    EquipmentsController,
    PlansController,
    InspectionsController,
    IssuesController,
    ReportsController,
    UsersController,
  ],
  providers: [
    PrismaService,
    BootstrapService,
    RedisService,
    StorageService,
    AuthService,
    BrandingService,
    FactoriesService,
    EquipmentsService,
    PlansService,
    NotificationsService,
    InspectionsService,
    IssuesService,
    ReportsService,
    UsersService,
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
