import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { TrackingService } from './tracking.service';

class UpsertPixelDto {
  @IsOptional() @IsString() platform?: string;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() pixelId?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsBoolean() serverSideEnabled?: boolean;
  @IsOptional() @IsString() accessToken?: string;
  @IsOptional() @IsString() testEventCode?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) events?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) parameters?: string[];
  @IsOptional() @IsObject() advancedMatching?: Record<string, boolean>;
}

@ApiTags('Ad Tracking Pixels')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/tracking')
export class TrackingController {
  constructor(private readonly trackingService: TrackingService) {}

  @Get()
  @ApiOperation({ summary: 'List store ad tracking pixels (CAPI tokens are encrypted and never returned)' })
  list(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.trackingService.list(req.resolvedStore.id);
  }

  @Post()
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create an ad tracking pixel' })
  create(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpsertPixelDto,
  ) {
    return this.trackingService.create(req.resolvedStore.id, {
      platform: dto.platform || 'meta',
      name: dto.name || 'Store Pixel',
      pixelId: dto.pixelId || '',
      enabled: dto.enabled,
      serverSideEnabled: dto.serverSideEnabled,
      accessToken: dto.accessToken,
      testEventCode: dto.testEventCode,
      events: dto.events,
      parameters: dto.parameters,
      advancedMatching: dto.advancedMatching,
    });
  }

  @Patch(':pixelId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update an ad tracking pixel' })
  update(
    @Param('storeId') _storeId: string,
    @Param('pixelId') pixelId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpsertPixelDto,
  ) {
    return this.trackingService.update(req.resolvedStore.id, pixelId, dto);
  }

  @Delete(':pixelId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Delete an ad tracking pixel' })
  remove(
    @Param('storeId') _storeId: string,
    @Param('pixelId') pixelId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.trackingService.remove(req.resolvedStore.id, pixelId);
  }
}
