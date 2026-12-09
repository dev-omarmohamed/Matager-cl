import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { PosReportQueryDto } from './dto/pos-report.dto';
import { PosReportsService } from './services/pos-reports.service';

@ApiTags('POS Business Intelligence & Reports')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/pos/reports')
export class PosReportsController {
  constructor(private readonly reports: PosReportsService) {}

  @Get('dashboard')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.FINANCE)
  @ApiOperation({
    summary: 'Authoritative POS BI report (sales, VAT, refunds, payment mix, hourly, cashier, branch, insights)',
  })
  getDashboard(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Query() query: PosReportQueryDto,
  ) {
    return this.reports.getDashboardReport(req.resolvedStore.id, query);
  }
}
