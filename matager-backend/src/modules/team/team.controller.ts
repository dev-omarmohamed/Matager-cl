import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsArray, IsEmail, IsIn, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { TeamService } from './team.service';

class CreateTeamMemberDto {
  @IsString() @MinLength(2) name!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() @MinLength(6) password?: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  @IsOptional() @IsString() @Matches(/^\d{4,8}$/) pin?: string;
  @IsOptional() @IsIn(['all', 'dedicated']) posNodeScope?: 'all' | 'dedicated';
  @IsOptional() @IsString() posNodeId?: string;
  @IsOptional() @IsString() shiftStart?: string;
  @IsOptional() @IsString() shiftEnd?: string;
}

class UpdateTeamMemberDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() role?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
  @IsOptional() @IsString() @Matches(/^\d{4,8}$/) pin?: string;
  @IsOptional() @IsIn(['all', 'dedicated']) posNodeScope?: 'all' | 'dedicated';
  @IsOptional() @IsString() posNodeId?: string;
  @IsOptional() @IsString() shiftStart?: string;
  @IsOptional() @IsString() shiftEnd?: string;
  @IsOptional() @IsIn(['ACTIVE', 'INACTIVE', 'SUSPENDED']) status?: string;
}

@ApiTags('Team & RBAC')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/team')
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @Get()
  @ApiOperation({ summary: 'List store team members (PINs are never returned)' })
  list(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.teamService.list(req.resolvedStore.id);
  }

  @Post()
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a store team member or cashier account' })
  create(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: CreateTeamMemberDto,
  ) {
    return this.teamService.create(req.resolvedStore.id, dto);
  }

  @Patch(':memberId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update a store team member role, permissions, PIN, or shift' })
  update(
    @Param('storeId') _storeId: string,
    @Param('memberId') memberId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpdateTeamMemberDto,
  ) {
    return this.teamService.update(req.resolvedStore.id, memberId, dto);
  }

  @Delete(':memberId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Remove a team member and revoke store access' })
  remove(
    @Param('storeId') _storeId: string,
    @Param('memberId') memberId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.teamService.remove(req.resolvedStore.id, memberId);
  }
}
