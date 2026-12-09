import {
  Body,
  Controller,
  Headers,
  Post,
  Req,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { ClaimPairingSessionDto, SubmitRemoteScanDto } from './dto/barcode.dto';
import { ScannerPairingService } from './services/scanner-pairing.service';

/**
 * Remote Smartphone Scanner Controller.
 *
 * Security model:
 * - `claim` requires a cryptographically random, single-use, 5-minute pairing token (or 6-char code)
 *   created by an authenticated desktop user and strictly bound to one store & session.
 * - `scan`, `heartbeat`, and `disconnect` require the session-scoped `X-Scanner-Device-Token` header,
 *   verified against SHA-256 hash in Firestore, revocable immediately by the desktop operator,
 *   and strictly isolated to the paired session's tenant.
 */
@ApiTags('Remote Smartphone Scanner')
@Controller('scanner/remote')
export class ScannerRemoteController {
  constructor(private readonly pairing: ScannerPairingService) {}

  @Public()
  @Post('claim')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @ApiOperation({ summary: 'Claim a pending desktop pairing session from a smartphone' })
  claimPairing(@Body() dto: ClaimPairingSessionDto, @Req() req: Request) {
    return this.pairing.claimPairingSession(dto, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Public()
  @Post('scan')
  @Throttle({ default: { limit: 90, ttl: 60000 } })
  @ApiOperation({ summary: 'Submit a scanned barcode/QR from a paired smartphone to the desktop' })
  submitScan(
    @Headers('x-scanner-device-token') deviceToken: string,
    @Body() dto: SubmitRemoteScanDto,
  ) {
    return this.pairing.submitRemoteScan(deviceToken, dto);
  }

  @Public()
  @Post('heartbeat')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Send smartphone scanner heartbeat and verify session is still active' })
  heartbeat(@Headers('x-scanner-device-token') deviceToken: string) {
    return this.pairing.heartbeatDevice(deviceToken);
  }

  @Public()
  @Post('disconnect')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Gracefully disconnect a paired smartphone scanner' })
  disconnect(@Headers('x-scanner-device-token') deviceToken: string) {
    return this.pairing.disconnectDevice(deviceToken);
  }
}
