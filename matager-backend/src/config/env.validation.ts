import { plainToInstance, Type } from 'class-transformer';
import {
  IsBooleanString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MinLength,
  validateSync,
} from 'class-validator';

enum Environment {
  Development = 'development',
  Production = 'production',
  Test = 'test',
  Staging = 'staging',
}

export class EnvironmentVariables {
  @IsEnum(Environment)
  @IsOptional()
  NODE_ENV: Environment = Environment.Development;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @IsOptional()
  PORT: number = 4000;

  @IsString()
  @IsOptional()
  API_PREFIX = 'api/v1';

  @IsBooleanString()
  @IsOptional()
  SWAGGER_ENABLED?: string;

  @IsString()
  @IsOptional()
  CORS_ORIGINS = 'http://localhost:3000';

  @IsString()
  @IsOptional()
  FRONTEND_URL = 'http://localhost:3000';

  // JWT Lifecycle
  @IsString()
  @MinLength(24)
  JWT_ACCESS_SECRET!: string;

  @IsString()
  @IsOptional()
  JWT_REFRESH_SECRET?: string;

  @IsString()
  @IsOptional()
  JWT_ISSUER = 'matager-eg-api';

  @IsString()
  @IsOptional()
  JWT_AUDIENCE = 'matager-eg-web';

  @IsString()
  @IsOptional()
  JWT_ACCESS_TTL = '15m';

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @IsOptional()
  JWT_REFRESH_TTL_DAYS: number = 30;

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @IsOptional()
  JWT_SESSION_TTL_HOURS: number = 12;

  @IsBooleanString()
  @IsOptional()
  COOKIE_SECURE?: string;

  @IsString()
  @IsOptional()
  COOKIE_DOMAIN?: string;

  @IsString()
  @IsOptional()
  ENCRYPTION_KEY?: string;

  // Firebase Admin SDK (Primary Database & Identity Provider)
  @IsString()
  @IsOptional()
  FIREBASE_PROJECT_ID?: string;

  @IsString()
  @IsOptional()
  FIREBASE_WEB_API_KEY?: string;

  @IsString()
  @IsOptional()
  FIREBASE_CLIENT_EMAIL?: string;

  @IsString()
  @IsOptional()
  FIREBASE_PRIVATE_KEY?: string;

  @IsString()
  @IsOptional()
  FIREBASE_DATABASE_URL?: string;

  @IsString()
  @IsOptional()
  FIREBASE_STORAGE_BUCKET?: string;

  @IsString()
  @IsOptional()
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;

  @IsString()
  @IsOptional()
  FIREBASE_AUTH_EMULATOR_HOST?: string;

  @IsString()
  @IsOptional()
  FIRESTORE_EMULATOR_HOST?: string;

  // Kashier Payment Gateway
  @IsString()
  @IsOptional()
  KASHIER_MERCHANT_ID?: string;

  @IsString()
  @IsOptional()
  KASHIER_API_KEY?: string;

  @IsString()
  @IsOptional()
  KASHIER_SECRET_KEY?: string;

  @IsString()
  @IsOptional()
  KASHIER_API_BASE_URL = 'https://test-api.kashier.io';

  @IsString()
  @IsOptional()
  KASHIER_CHECKOUT_URL = 'https://checkout.kashier.io';

  @IsString()
  @IsOptional()
  KASHIER_MODE = 'test';

  @IsString()
  @IsOptional()
  KASHIER_WEBHOOK_URL?: string;

  // Redis
  @IsString()
  @IsOptional()
  REDIS_URL = 'redis://localhost:6379';

  @IsBooleanString()
  @IsOptional()
  REDIS_ENABLED = 'true';

  // Storage & CDN
  @IsString()
  @IsOptional()
  STORAGE_DRIVER = 'firebase';

  @IsString()
  @IsOptional()
  STORAGE_LOCAL_DIR = './uploads';

  @IsString()
  @IsOptional()
  CDN_BASE_URL = 'http://localhost:4000/uploads';

  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @IsOptional()
  MAX_UPLOAD_SIZE_MB: number = 10;

  // Lead Webhooks
  @IsString()
  @IsOptional()
  WHOLESALE_WEBHOOK_URL?: string;

  // Mail (SMTP + Resend)
  @IsString()
  @IsOptional()
  RESEND_API_KEY?: string;

  @IsString()
  @IsOptional()
  MAIL_HOST?: string;

  @IsOptional()
  @IsString()
  MAIL_PORT?: string;

  @IsOptional()
  @IsString()
  MAIL_USER?: string;

  @IsOptional()
  @IsString()
  MAIL_PASSWORD?: string;

  @IsOptional()
  @IsString()
  MAIL_FROM?: string;

  @IsOptional()
  @IsString()
  MAIL_SECURE?: string;

  @IsOptional()
  @IsString()
  LEADS_NOTIFICATION_EMAIL?: string;
}

export function validateEnv(config: Record<string, unknown>) {
  const validatedConfig = plainToInstance(EnvironmentVariables, config, {
    enableImplicitConversion: true,
  });

  const errors = validateSync(validatedConfig, {
    skipMissingProperties: false,
  });

  if (errors.length > 0) {
    throw new Error(
      `Environment validation failed:\n${errors
        .map((e) => `${e.property}: ${Object.values(e.constraints || {}).join(', ')}`)
        .join('\n')}`,
    );
  }
  return validatedConfig;
}

