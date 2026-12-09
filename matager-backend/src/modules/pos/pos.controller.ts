import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, Matches, Min, MinLength } from 'class-validator';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { PosService } from './pos.service';

class CreateTerminalDto {
  @IsString() @MinLength(2) name!: string;
  @IsOptional() @IsString() branchName?: string;
  @IsOptional() @IsString() branchId?: string;
  @IsOptional() @IsString() staffName?: string;
  @IsOptional() @IsString() @Matches(/^\d{4,8}$/) pin?: string;
}

class UpdateTerminalDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsString() branchId?: string;
  @IsOptional() @IsString() branchName?: string;
  @IsOptional() @IsString() staffName?: string;
  @IsOptional() @IsIn(['ACTIVE', 'OFFLINE', 'SUSPENDED']) status?: string;
  @IsOptional() @IsString() @Matches(/^\d{4,8}$/) pin?: string;
}

class OpenShiftDto {
  @IsString() terminalId!: string;
  @IsString() teamMemberId!: string;
  @IsNumber() @Min(0) openingFloat!: number;
}

class CloseShiftDto {
  @IsNumber() @Min(0) closingFloat!: number;
}

@ApiTags('POS Terminals & Shifts')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/pos')
export class PosController {
  constructor(private readonly posService: PosService) {}

  @Get('terminals')
  @ApiOperation({ summary: 'List store POS terminals' })
  listTerminals(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.posService.listTerminals(req.resolvedStore.id);
  }

  @Post('terminals')
  @ApiOperation({ summary: 'Create a new POS terminal' })
  createTerminal(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: CreateTerminalDto,
  ) {
    return this.posService.createTerminal(req.resolvedStore.id, dto);
  }

  @Patch('terminals/:terminalId')
  @ApiOperation({ summary: 'Update a POS terminal status, staff, or PIN' })
  updateTerminal(
    @Param('storeId') _storeId: string,
    @Param('terminalId') terminalId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpdateTerminalDto,
  ) {
    return this.posService.updateTerminal(req.resolvedStore.id, terminalId, dto);
  }

  @Delete('terminals/:terminalId')
  @ApiOperation({ summary: 'Delete a POS terminal' })
  deleteTerminal(
    @Param('storeId') _storeId: string,
    @Param('terminalId') terminalId: string,
    @Req() req: { resolvedStore: { id: string } },
  ) {
    return this.posService.deleteTerminal(req.resolvedStore.id, terminalId);
  }

  @Get('shifts')
  @ApiOperation({ summary: 'List POS shifts' })
  listShifts(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.posService.listShifts(req.resolvedStore.id);
  }

  @Post('shifts/open')
  @ApiOperation({ summary: 'Open a POS cashier shift' })
  openShift(
    @Param('storeId') _storeId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: OpenShiftDto,
  ) {
    return this.posService.openShift(req.resolvedStore.id, dto);
  }

  @Post('shifts/:shiftId/close')
  @ApiOperation({ summary: 'Close a POS cashier shift and calculate cash variance' })
  closeShift(
    @Param('storeId') _storeId: string,
    @Param('shiftId') shiftId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: CloseShiftDto,
  ) {
    return this.posService.closeShift(req.resolvedStore.id, shiftId, dto.closingFloat);
  }
}
