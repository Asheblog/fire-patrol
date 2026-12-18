import { Controller, Get, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthUserPayload } from '../../common/utils/factory-scope';
import { ReportsService } from './reports.service';

@Controller('api/reports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @RequirePermissions('dashboard:read')
  @Get('dashboard')
  dashboard(@CurrentUser() user: AuthUserPayload, @Query('factoryId') factoryId?: string) {
    return this.service.dashboard(user, factoryId ? Number(factoryId) : undefined);
  }

  @RequirePermissions('report:read')
  @Get('compliance')
  compliance(@CurrentUser() user: AuthUserPayload, @Query('factoryId') factoryId?: string) {
    return this.service.complianceReport(user, factoryId ? Number(factoryId) : undefined);
  }

  @RequirePermissions('report:read')
  @Get('export/issues')
  async exportIssues(@CurrentUser() user: AuthUserPayload, @Res() res: Response) {
    const buf = await this.service.exportIssuesExcel(user);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="fire-patrol-issues.xlsx"');
    res.send(buf);
  }
}
