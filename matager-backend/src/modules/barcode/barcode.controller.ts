import {
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  Sse,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { Observable } from 'rxjs';
import { CurrentUser, StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';

interface RequestUser {
  id: string;
  email?: string;
  name?: string;
  role: string;
  employeeId?: string;
}
import { BarcodeActor, BarcodeEntityType } from './barcode.types';
import {
  AssignBarcodeDto,
  CreatePairingSessionDto,
  DeactivateBarcodeDto,
  GenerateBarcodeDto,
  GenerateQrDto,
  ProcessScanDto,
  RenderBarcodeQueryDto,
  UpdateBarcodeIdentifierDto,
  UpdateScannerSettingsDto,
  UpsertLabelTemplateDto,
} from './dto/barcode.dto';
import { BarcodeGeneratorService } from './services/barcode-generator.service';
import { BarcodeIdentifierService } from './services/barcode-identifier.service';
import { LabelTemplateService } from './services/label-template.service';
import { ScanProcessorService } from './services/scan-processor.service';
import { ScannerPairingService } from './services/scanner-pairing.service';

interface StoreRequest {
  resolvedStore: { id: string; name?: string };
  storeMembership?: { id?: string; role?: string; branchId?: string };
}

function buildActor(user: RequestUser, req: StoreRequest): BarcodeActor {
  return {
    actorId: user.employeeId ? `emp:${user.employeeId}` : user.id,
    actorName: user.name || user.email || user.id,
    actorRole: req.storeMembership?.role || user.role,
    userId: user.employeeId ? null : user.id,
    employeeId: user.employeeId || req.storeMembership?.id || null,
    branchId: req.storeMembership?.branchId || null,
  };
}

@ApiTags('Barcode & QR')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/barcode')
export class BarcodeController {
  constructor(
    private readonly generator: BarcodeGeneratorService,
    private readonly identifiers: BarcodeIdentifierService,
    private readonly scanProcessor: ScanProcessorService,
    private readonly pairing: ScannerPairingService,
    private readonly labels: LabelTemplateService,
  ) {}

  // ───────────────────────────── IDENTIFIERS ─────────────────────────────

  @Get('identifiers')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'List barcode & QR identifiers for a store or specific entity' })
  listIdentifiers(
    @Req() req: StoreRequest,
    @Query('entityType') entityType?: BarcodeEntityType,
    @Query('entityId') entityId?: string,
    @Query('productId') productId?: string,
    @Query('status') status?: 'ACTIVE' | 'INACTIVE' | 'REVOKED',
    @Query('kind') kind?: 'BARCODE' | 'QR',
  ) {
    return this.identifiers.listIdentifiers(req.resolvedStore.id, {
      entityType,
      entityId,
      productId,
      status,
      kind,
    });
  }

  @Post('generate')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Generate and assign a unique valid barcode to an entity' })
  generateBarcode(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Body() dto: GenerateBarcodeDto,
  ) {
    return this.identifiers.generateBarcodeForEntity(
      req.resolvedStore.id,
      dto,
      buildActor(user, req),
    );
  }

  @Post('qr/generate')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Generate a verifiable signed QR or storefront URL QR for an entity' })
  generateQr(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Body() dto: GenerateQrDto,
  ) {
    return this.identifiers.generateQrForEntity(
      req.resolvedStore.id,
      dto,
      buildActor(user, req),
    );
  }

  @Post('assign')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Manually assign a validated barcode or QR to an entity' })
  assignBarcode(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Body() dto: AssignBarcodeDto,
  ) {
    return this.identifiers.assignIdentifier(
      req.resolvedStore.id,
      dto,
      buildActor(user, req),
    );
  }

  @Patch('identifiers/:identifierId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Update an assigned barcode identifier' })
  updateIdentifier(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Param('identifierId') identifierId: string,
    @Body() dto: UpdateBarcodeIdentifierDto,
  ) {
    return this.identifiers.updateIdentifier(
      req.resolvedStore.id,
      identifierId,
      dto,
      buildActor(user, req),
    );
  }

  @Delete('identifiers/:identifierId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Deactivate an assigned barcode identifier' })
  deactivateIdentifier(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Param('identifierId') identifierId: string,
    @Body() dto: DeactivateBarcodeDto,
  ) {
    return this.identifiers.deactivateIdentifier(
      req.resolvedStore.id,
      identifierId,
      dto?.reason,
      buildActor(user, req),
    );
  }

  @Get('history/:entityId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'View barcode and QR history & audit log for an entity' })
  getHistory(@Req() req: StoreRequest, @Param('entityId') entityId: string) {
    return this.identifiers.getEntityHistory(req.resolvedStore.id, entityId);
  }

  // ───────────────────────────── IMAGE RENDERING ─────────────────────────────

  @Get('render')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Render a barcode or QR image as PNG or SVG' })
  async renderCode(@Query() query: RenderBarcodeQueryDto, @Res() res: Response) {
    const output = query.output || 'svg';
    if (output === 'png') {
      const buf = await this.generator.renderPng({
        code: query.code,
        format: query.format,
        scale: query.scale,
        height: query.height,
        includeText: query.includeText,
        ecLevel: query.ecLevel,
      });
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buf);
      return;
    }

    const svg = this.generator.renderSvg({
      code: query.code,
      format: query.format,
      scale: query.scale,
      height: query.height,
      includeText: query.includeText,
      ecLevel: query.ecLevel,
    });
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(svg);
  }

  // ───────────────────────────── UNIFIED SCAN ENGINE ─────────────────────────────

  @Post('scan')
  @Throttle({ default: { limit: 180, ttl: 60000 } })
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Process a barcode or QR scan through the unified lookup pipeline' })
  processScan(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Body() dto: ProcessScanDto,
  ) {
    return this.scanProcessor.processScan(req.resolvedStore.id, dto, buildActor(user, req));
  }

  // ───────────────────────────── PHONE SCANNER PAIRING ─────────────────────────────

  @Post('scanner/sessions')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Create a temporary pairing QR session to connect a smartphone scanner' })
  createPairingSession(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Body() dto: CreatePairingSessionDto,
  ) {
    return this.pairing.createPairingSession(
      req.resolvedStore.id,
      req.resolvedStore.name || 'Matager Store',
      dto,
      buildActor(user, req),
    );
  }

  @Get('scanner/sessions')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'List active and recent wireless scanner pairing sessions' })
  listSessions(@Req() req: StoreRequest) {
    return this.pairing.listStoreSessions(req.resolvedStore.id);
  }

  @Get('scanner/sessions/:sessionId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Get status of a specific wireless scanner pairing session' })
  getSessionStatus(@Req() req: StoreRequest, @Param('sessionId') sessionId: string) {
    return this.pairing.getSessionStatus(req.resolvedStore.id, sessionId);
  }

  @Get('scanner/sessions/:sessionId/events')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Fetch recent or missed scan events for a pairing session' })
  getSessionEvents(
    @Req() req: StoreRequest,
    @Param('sessionId') sessionId: string,
    @Query('since') since?: string,
  ) {
    return this.pairing.getSessionEvents(req.resolvedStore.id, sessionId, since);
  }

  @Sse('scanner/sessions/:sessionId/stream')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Real-time Server-Sent Events stream for paired smartphone scans' })
  streamSession(
    @Req() req: StoreRequest,
    @Param('sessionId') sessionId: string,
  ): Promise<Observable<MessageEvent>> {
    return this.pairing.createSessionStream(req.resolvedStore.id, sessionId);
  }

  @Post('scanner/sessions/:sessionId/events/:eventId/ack')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Acknowledge receipt of a remote smartphone scan event' })
  acknowledgeEvent(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Param('sessionId') sessionId: string,
    @Param('eventId') eventId: string,
  ) {
    return this.pairing.acknowledgeScanEvent(
      req.resolvedStore.id,
      sessionId,
      eventId,
      buildActor(user, req),
    );
  }

  @Delete('scanner/sessions/:sessionId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Revoke and disconnect a paired smartphone scanner session' })
  revokeSession(
    @Req() req: StoreRequest,
    @CurrentUser() user: RequestUser,
    @Param('sessionId') sessionId: string,
  ) {
    return this.pairing.revokeSession(req.resolvedStore.id, sessionId, buildActor(user, req));
  }

  // ───────────────────────────── LABEL TEMPLATES & SETTINGS ─────────────────────────────

  @Get('labels/templates')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'List built-in and custom label templates for the store' })
  listLabelTemplates(@Req() req: StoreRequest) {
    return this.labels.listTemplates(req.resolvedStore.id);
  }

  @Post('labels/templates')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Create a custom label template' })
  createLabelTemplate(@Req() req: StoreRequest, @Body() dto: UpsertLabelTemplateDto) {
    return this.labels.createTemplate(req.resolvedStore.id, dto);
  }

  @Delete('labels/templates/:templateId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Delete a custom label template' })
  deleteLabelTemplate(@Req() req: StoreRequest, @Param('templateId') templateId: string) {
    return this.labels.deleteTemplate(req.resolvedStore.id, templateId);
  }

  @Get('settings')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.STOCK_KEEPER)
  @ApiOperation({ summary: 'Get store scanner & barcode settings' })
  getScannerSettings(@Req() req: StoreRequest) {
    return this.labels.getScannerSettings(req.resolvedStore.id);
  }

  @Patch('settings')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Update store scanner & barcode settings' })
  updateScannerSettings(@Req() req: StoreRequest, @Body() dto: UpdateScannerSettingsDto) {
    return this.labels.updateScannerSettings(req.resolvedStore.id, dto);
  }
}
