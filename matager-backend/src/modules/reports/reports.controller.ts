import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { GenerateReportDto } from './dto/report.dto';
import { ReportsService } from './reports.service';

@ApiTags('Reports & Printing')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('templates')
  @ApiOperation({
    summary: 'List all available business report templates, columns, and supported filters',
  })
  getTemplates() {
    return this.reportsService.getTemplates();
  }

  @Post('generate')
  @ApiOperation({
    summary: 'Generate structured report data for in-system preview and printing',
  })
  generateReport(@Req() req: any, @Body() dto: GenerateReportDto) {
    return this.reportsService.generateReport(req.resolvedStore.id, dto);
  }

  @Post('export/excel')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.FINANCE)
  @ApiOperation({
    summary: 'Generate and download a formatted multi-sheet Excel (.xlsx) report',
  })
  async exportExcel(
    @Req() req: any,
    @Body() dto: GenerateReportDto,
    @Res() res: Response,
  ) {
    const file = await this.reportsService.exportExcel(req.resolvedStore.id, dto);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Content-Length', String(file.buffer.length));
    res.send(file.buffer);
  }

  @Post('export/pdf')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.FINANCE)
  @ApiOperation({
    summary: 'Generate and download a formatted PDF (.pdf) report',
  })
  async exportPdf(
    @Req() req: any,
    @Body() dto: GenerateReportDto,
    @Res() res: Response,
  ) {
    const file = await this.reportsService.exportPdf(req.resolvedStore.id, dto);
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    res.setHeader('Content-Length', String(file.buffer.length));
    res.send(file.buffer);
  }
}
