import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { StoreStatus, UserRole } from '../../common/enums/domain.enums';
import { AuthenticatedUser, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { AdminService } from './admin.service';

class ProvisionStoreDto {
  @IsString() storeName!: string;
  @IsOptional() @IsString() subdomain?: string;
  @IsString() ownerName!: string;
  @IsEmail() ownerEmail!: string;
  @IsOptional() @IsString() ownerPhone?: string;
  @IsOptional() @IsString() country?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() plan?: string;
  @IsOptional() @IsInt() @Min(1) @Max(20) posNodesCount?: number;
}

class UpdateStatusDto {
  @IsIn(['ACTIVE', 'TRIAL', 'PAST_DUE', 'SUSPENDED', 'PENDING'])
  status!: StoreStatus;
}

class UpdateCommissionDto {
  @IsNumber() @Min(0) @Max(50) commissionRate!: number;
}

class UpdateFeatureFlagDto {
  @IsOptional() @IsBoolean() isEnabled?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100) rolloutPercentage?: number;
}

@ApiTags('Super Admin Governance')
@ApiBearerAuth()
@Roles(UserRole.SUPER_ADMIN)
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Platform-wide KPIs across all stores' })
  overview() {
    return this.adminService.getOverview();
  }

  @Get('stores')
  @ApiOperation({ summary: 'List all platform stores with filters' })
  listStores(
    @Query('status') status?: string,
    @Query('country') country?: string,
    @Query('plan') plan?: string,
    @Query('search') search?: string,
  ) {
    return this.adminService.listStores({ status, country, plan, search });
  }

  @Post('stores')
  @ApiOperation({ summary: 'Provision a new multi-tenant store from Super Admin' })
  provision(@CurrentUser() admin: AuthenticatedUser, @Body() dto: ProvisionStoreDto) {
    return this.adminService.provisionStore(admin.id, dto);
  }

  @Patch('stores/:storeId/status')
  @ApiOperation({ summary: 'Update a tenant store status' })
  updateStatus(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: UpdateStatusDto,
  ) {
    return this.adminService.updateStoreStatus(admin.id, storeId, dto.status);
  }

  @Patch('stores/:storeId/commission')
  @ApiOperation({ summary: 'Update a tenant store platform commission rate' })
  updateCommission(
    @CurrentUser() admin: AuthenticatedUser,
    @Param('storeId') storeId: string,
    @Body() dto: UpdateCommissionDto,
  ) {
    return this.adminService.updateStoreCommission(admin.id, storeId, dto.commissionRate);
  }

  @Delete('stores/:storeId')
  @ApiOperation({ summary: 'Soft-delete a tenant store' })
  remove(@CurrentUser() admin: AuthenticatedUser, @Param('storeId') storeId: string) {
    return this.adminService.deleteStore(admin.id, storeId);
  }

  @Get('requests')
  @ApiOperation({ summary: 'List enterprise store-owner and wholesaler lead requests' })
  listRequests() {
    return this.adminService.listLeadRequests();
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'List immutable Super Admin audit logs' })
  listAuditLogs() {
    return this.adminService.listAuditLogs();
  }

  @Get('feature-flags')
  @ApiOperation({ summary: 'List platform feature flags' })
  listFeatureFlags() {
    return this.adminService.listFeatureFlags();
  }

  @Patch('feature-flags/:id')
  @ApiOperation({ summary: 'Toggle or adjust rollout percentage for a feature flag' })
  updateFlag(@Param('id') id: string, @Body() dto: UpdateFeatureFlagDto) {
    return this.adminService.updateFeatureFlag(id, dto);
  }
}
