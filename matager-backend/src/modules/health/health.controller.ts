import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { FirebaseAdminService } from '../../infrastructure/firebase/firebase-admin.service';
import { CacheService } from '../cache/cache.service';
import { MailService } from '../mail/mail.service';
import { Public } from '../../common/decorators/auth.decorators';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly firebase: FirebaseAdminService,
    private readonly cache: CacheService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Liveness and dependency readiness check (Firebase Admin, Redis, Kashier)' })
  async check() {
    const kashierReady = Boolean(
      this.config.get<string>('KASHIER_MERCHANT_ID') &&
        this.config.get<string>('KASHIER_API_KEY'),
    );

    return {
      status: this.firebase.isConfigured ? 'ok' : 'awaiting_firebase_credentials',
      service: 'matager-backend',
      timestamp: new Date().toISOString(),
      dependencies: {
        firebaseAdmin: this.firebase.isConfigured
          ? this.firebase.isEmulatorMode
            ? 'emulator'
            : 'connected'
          : 'awaiting_credentials',
        firebaseStorageEngine: this.firebase.isConfigured
          ? this.firebase.isUsingRtdbFallback
            ? 'realtime_database'
            : 'firestore'
          : 'unconfigured',
        firebaseAuthRest: this.firebase.hasWebApiKey ? 'configured' : 'missing_web_api_key',
        redis: this.cache.getStatus(),
        kashier: kashierReady ? 'configured' : 'awaiting_credentials',
        email: this.mail.getStatus(),
      },
    };
  }
}
