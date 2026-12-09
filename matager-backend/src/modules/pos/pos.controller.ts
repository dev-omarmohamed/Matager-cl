import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { RegisterProductBarcodeDto } from './dto/pos-checkout.dto';
import { ExecuteInventoryOperationDto } from './dto/pos-inventory-operation.dto';
import { VerifyManagerApprovalDto } from './dto/pos-customer.dto';
import { UpdatePosSettingsDto } from './dto/pos-settings.dto';
import {
  ClosePosShiftDto,
  CreateCashMovementDto,
  OpenPosShiftDto,
  ReopenPosShiftDto,
} from './dto/pos-shift.dto';
import {
  CreatePosTerminalDto,
  UpdatePosTerminalDto,
  VerifyTerminalPinDto,
} from './dto/pos-terminal.dto';
import { PosApprovalService } from './services/pos-approval.service';
import { PosInventoryService } from './services/pos-inventory.service';
import { PosSettingsService } from './services/pos-settings.service';
import { PosShiftService } from './services/pos-shift.service';
import { PosTerminalService } from './services/pos-terminal.service';
import { resolvePosActor } from './utils/pos-permissions.util';

@ApiTags('POS Terminals, Shifts & Settings')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/pos')
export class PosController {
  constructor(
    private readonly terminals: PosTerminalService,
    private readonly shifts: PosShiftService,
    private readonly settings: PosSettingsService,
    private readonly inventory: PosInventoryService,
    private readonly approval: PosApprovalService,
  ) {}

  // ==================== TERMINALS ====================

  @Get('terminals')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'List store POS terminals' })
  listTerminals(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Query('branchId') branchId?: string,
  ) {
    return this.terminals.listTerminals(req.resolvedStore.id, branchId);
  }

  @Post('terminals')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a new POS terminal (enforces subscription terminal limit)' })
  createTerminal(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: CreatePosTerminalDto,
  ) {
    return this.terminals.createTerminal(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Patch('terminals/:terminalId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update POS terminal configuration, branch, status, or PIN' })
  updateTerminal(
    @Param('storeId') _storeId: string,
    @Param('terminalId') terminalId: string,
    @Req() req: any,
    @Body() dto: UpdatePosTerminalDto,
  ) {
    return this.terminals.updateTerminal(req.resolvedStore.id, terminalId, dto, resolvePosActor(req));
  }

  @Delete('terminals/:terminalId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Delete a POS terminal (blocked if a shift is OPEN)' })
  deleteTerminal(
    @Param('storeId') _storeId: string,
    @Param('terminalId') terminalId: string,
    @Req() req: any,
  ) {
    return this.terminals.deleteTerminal(req.resolvedStore.id, terminalId, resolvePosActor(req));
  }

  @Post('terminals/:terminalId/verify-pin')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Verify terminal PIN' })
  verifyTerminalPin(
    @Param('storeId') _storeId: string,
    @Param('terminalId') terminalId: string,
    @Req() req: any,
    @Body() dto: VerifyTerminalPinDto,
  ) {
    return this.terminals.verifyTerminalPin(req.resolvedStore.id, terminalId, dto.pin);
  }

  // ==================== SHIFTS & CASH MOVEMENTS ====================

  @Get('shifts')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'List POS shifts (cashiers see only their own shifts)' })
  listShifts(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Query('terminalId') terminalId?: string,
    @Query('status') status?: string,
  ) {
    return this.shifts.listShifts(req.resolvedStore.id, resolvePosActor(req), { terminalId, status });
  }

  @Get('shifts/active/:terminalId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Get active OPEN shift for a terminal' })
  getActiveShift(
    @Param('storeId') _storeId: string,
    @Param('terminalId') terminalId: string,
    @Req() req: any,
  ) {
    return this.shifts.getActiveShift(req.resolvedStore.id, terminalId);
  }

  @Post('shifts/open')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Open a POS cashier shift (prevents duplicate active shifts per terminal)' })
  openShift(@Param('storeId') _storeId: string, @Req() req: any, @Body() dto: OpenPosShiftDto) {
    return this.shifts.openShift(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Get('shifts/:shiftId/summary')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'Get live X-Report / Z-Report reconciliation summary for a shift' })
  getShiftSummary(
    @Param('storeId') _storeId: string,
    @Param('shiftId') shiftId: string,
    @Req() req: any,
  ) {
    return this.shifts.calculateShiftSummary(req.resolvedStore.id, shiftId);
  }

  @Post('shifts/:shiftId/close')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Close a POS shift with full cash reconciliation & variance check' })
  closeShift(
    @Param('storeId') _storeId: string,
    @Param('shiftId') shiftId: string,
    @Req() req: any,
    @Body() dto: ClosePosShiftDto,
  ) {
    return this.shifts.closeShift(req.resolvedStore.id, shiftId, dto, resolvePosActor(req));
  }

  @Post('shifts/:shiftId/reopen')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Reopen a closed POS shift with mandatory audit reason' })
  reopenShift(
    @Param('storeId') _storeId: string,
    @Param('shiftId') shiftId: string,
    @Req() req: any,
    @Body() dto: ReopenPosShiftDto,
  ) {
    return this.shifts.reopenShift(req.resolvedStore.id, shiftId, dto, resolvePosActor(req));
  }

  @Get('shifts/:shiftId/cash-movements')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'List cash in/out/expense/drop movements for a shift' })
  listCashMovements(
    @Param('storeId') _storeId: string,
    @Param('shiftId') shiftId: string,
    @Req() req: any,
  ) {
    return this.shifts.listCashMovements(req.resolvedStore.id, shiftId);
  }

  @Post('shifts/:shiftId/cash-movements')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Record cash in, cash out, expense, cash drop, or adjustment' })
  addCashMovement(
    @Param('storeId') _storeId: string,
    @Param('shiftId') shiftId: string,
    @Req() req: any,
    @Body() dto: CreateCashMovementDto,
  ) {
    return this.shifts.addCashMovement(req.resolvedStore.id, shiftId, dto, resolvePosActor(req));
  }

  // ==================== SETTINGS & APPROVALS ====================

  @Get('settings')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'Get store POS configuration and receipt policies' })
  getSettings(@Param('storeId') _storeId: string, @Req() req: any) {
    return this.settings.getSettings(req.resolvedStore.id);
  }

  @Patch('settings')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update store POS configuration and policies' })
  updateSettings(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: UpdatePosSettingsDto,
  ) {
    return this.settings.updateSettings(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Post('approvals/verify')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Verify Manager PIN for a restricted POS action' })
  verifyApproval(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: VerifyManagerApprovalDto,
  ) {
    return this.approval.verifyManagerApproval({
      storeId: req.resolvedStore.id,
      actor: resolvePosActor(req),
      managerPin: dto.managerPin,
      action: dto.action,
      entityType: 'PosApproval',
      entityId: dto.action,
      reason: dto.reason,
    });
  }

  // ==================== BARCODE & INVENTORY MOVEMENTS ====================

  @Get('barcode/:code')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Lookup product, variant, or unit conversion by barcode or SKU' })
  lookupBarcode(
    @Param('storeId') _storeId: string,
    @Param('code') code: string,
    @Req() req: any,
  ) {
    return this.inventory.lookupByBarcode(req.resolvedStore.id, code);
  }

  @Post('products/:productId/barcode')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Register or associate a barcode with an existing product or variant' })
  registerBarcode(
    @Param('storeId') _storeId: string,
    @Param('productId') productId: string,
    @Req() req: any,
    @Body() dto: RegisterProductBarcodeDto,
  ) {
    return this.inventory.registerBarcode(req.resolvedStore.id, productId, dto.barcode, {
      variantId: dto.variantId,
      setPrimary: dto.setPrimary,
    });
  }

  @Get('inventory/movements')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER, UserRole.FINANCE)
  @ApiOperation({ summary: 'List immutable inventory movement ledger entries' })
  listInventoryMovements(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Query('productId') productId?: string,
    @Query('branchId') branchId?: string,
  ) {
    return this.inventory.listMovements(req.resolvedStore.id, { productId, branchId });
  }

  @Post('inventory/operations')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({
    summary: 'Execute authoritative scan-driven inventory operation (adjust, receive, count, transfer)',
  })
  executeInventoryOperation(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() body: ExecuteInventoryOperationDto,
  ) {
    const actor = resolvePosActor(req);
    return this.inventory.executeInventoryOperation(req.resolvedStore.id, {
      ...body,
      employeeId: actor.actorId,
    });
  }
}
