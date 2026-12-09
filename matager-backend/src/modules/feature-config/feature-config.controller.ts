import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedUser,
  CurrentUser,
  StoreRoles,
} from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import {
  ResetFeatureConfigDto,
  UpdateFeatureConfigDto,
  UpdateRolePermissionsDto,
  UpdateUserOverridesDto,
} from './dto/feature-config.dto';
import { FeatureConfigService } from './feature-config.service';

@ApiTags('Feature Configuration')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/feature-config')
export class FeatureConfigController {
  constructor(private readonly featureConfigService: FeatureConfigService) {}

  @Get()
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({
    summary:
      'Get full store feature configuration, canonical feature registry, roles metadata, and employees',
  })
  getStoreFeatureConfig(@Req() req: any) {
    return this.featureConfigService.getStoreFeatureConfig(req.resolvedStore.id);
  }

  @Get('effective')
  @ApiOperation({
    summary:
      'Resolve effective feature permissions for the currently authenticated user or POS employee',
  })
  getEffectivePermissions(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.featureConfigService.getEffectivePermissions(
      req.resolvedStore.id,
      user,
      req.storeMembership,
      req.resolvedStore,
    );
  }

  @Put()
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({
    summary:
      'Update global feature toggles, role permission matrices, and/or individual user overrides',
  })
  updateFeatureConfig(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateFeatureConfigDto,
  ) {
    return this.featureConfigService.updateFeatureConfig(
      req.resolvedStore.id,
      user,
      dto,
    );
  }

  @Patch('role/:role')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update permission toggles for a specific role' })
  updateRolePermissions(
    @Req() req: any,
    @Param('role') role: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateRolePermissionsDto,
  ) {
    return this.featureConfigService.updateRolePermissions(
      req.resolvedStore.id,
      role,
      user,
      dto.permissions,
    );
  }

  @Patch('user/:memberId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({
    summary: 'Set or clear per-user / per-employee feature overrides',
  })
  updateUserOverrides(
    @Req() req: any,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateUserOverridesDto,
  ) {
    return this.featureConfigService.updateUserOverrides(
      req.resolvedStore.id,
      memberId,
      user,
      dto,
    );
  }

  @Post('reset')
  @StoreRoles(UserRole.STORE_OWNER)
  @ApiOperation({
    summary: 'Reset store feature configuration (all, global, roles, or users) to defaults',
  })
  resetFeatureConfig(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ResetFeatureConfigDto,
  ) {
    return this.featureConfigService.resetFeatureConfig(
      req.resolvedStore.id,
      user,
      dto,
    );
  }
}
