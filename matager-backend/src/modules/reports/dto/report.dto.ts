import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export enum ReportType {
  EXECUTIVE_SUMMARY = 'EXECUTIVE_SUMMARY',
  SALES_ORDERS = 'SALES_ORDERS',
  INVENTORY_VALUATION = 'INVENTORY_VALUATION',
  FINANCIAL_LEDGER = 'FINANCIAL_LEDGER',
  POS_SHIFTS = 'POS_SHIFTS',
  CUSTOMERS_CRM = 'CUSTOMERS_CRM',
  DISCOUNTS_PROMOS = 'DISCOUNTS_PROMOS',
  TEAM_ACTIVITY = 'TEAM_ACTIVITY',
}

export class GenerateReportDto {
  @ApiProperty({ enum: ReportType })
  @IsEnum(ReportType)
  reportType!: ReportType;

  @ApiPropertyOptional({ description: 'Start date (ISO YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  dateFrom?: string;

  @ApiPropertyOptional({ description: 'End date (ISO YYYY-MM-DD)' })
  @IsOptional()
  @IsString()
  dateTo?: string;

  @ApiPropertyOptional({ enum: ['ALL', 'ONLINE', 'POS'], default: 'ALL' })
  @IsOptional()
  @IsIn(['ALL', 'ONLINE', 'POS'])
  channel?: 'ALL' | 'ONLINE' | 'POS';

  @ApiPropertyOptional({ description: 'Optional order/payment/stock status filter' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  status?: string;

  @ApiPropertyOptional({ description: 'Optional product category filter' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @ApiPropertyOptional({ enum: ['en', 'ar'], default: 'en' })
  @IsOptional()
  @IsIn(['en', 'ar'])
  locale?: 'en' | 'ar';

  @ApiPropertyOptional({ enum: ['portrait', 'landscape'], default: 'landscape' })
  @IsOptional()
  @IsIn(['portrait', 'landscape'])
  orientation?: 'portrait' | 'landscape';

  @ApiPropertyOptional({ enum: ['A4', 'LETTER'], default: 'A4' })
  @IsOptional()
  @IsIn(['A4', 'LETTER'])
  paperSize?: 'A4' | 'LETTER';

  @ApiPropertyOptional({
    description: 'Subset of column keys to include in preview/export',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  selectedColumns?: string[];

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  includeSummary?: boolean;

  @ApiPropertyOptional({ description: 'Custom report title override' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  customTitle?: string;

  @ApiPropertyOptional({ description: 'Optional footer/preparer notes' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}
