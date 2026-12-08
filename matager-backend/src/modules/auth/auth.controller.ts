import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterCashierDto,
  RegisterStoreOwnerDto,
  RegisterWholesalerDto,
  ResetPasswordDto,
  VerifyCashierDto,
  VerifyResetCodeDto,
} from './dto/auth.dto';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
} from '../../common/decorators/auth.decorators';
import { extractClientIp } from '../../common/utils/login-metadata.util';

const REFRESH_COOKIE_NAME = 'matager_refresh_token';

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly config: ConfigService,
  ) {}

  private getCookiePath(): string {
    const prefix = this.config.get<string>('API_PREFIX', 'api/v1').replace(/^\/+|\/+$/g, '');
    return `/${prefix}/auth`;
  }

  private setRefreshCookie(res: Response, token: string) {
    const isSecure =
      this.config.get<string>('COOKIE_SECURE') === 'true' ||
      this.config.get<string>('NODE_ENV') === 'production';
    const domain = this.config.get<string>('COOKIE_DOMAIN') || undefined;
    const ttlDays = this.config.get<number>('JWT_REFRESH_TTL_DAYS', 30);

    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: this.getCookiePath(),
      domain,
      maxAge: ttlDays * 24 * 60 * 60 * 1000,
    });
  }

  private clearRefreshCookie(res: Response) {
    const isSecure =
      this.config.get<string>('COOKIE_SECURE') === 'true' ||
      this.config.get<string>('NODE_ENV') === 'production';
    const domain = this.config.get<string>('COOKIE_DOMAIN') || undefined;
    res.clearCookie(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: this.getCookiePath(),
      domain,
    });
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register')
  @ApiOperation({ summary: 'Initial registration (alias for store-owner registration)' })
  async register(
    @Body() dto: RegisterStoreOwnerDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.registerStoreOwner(dto, req, res);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register/store-owner')
  @ApiOperation({ summary: 'Register Store Owner via Firebase Auth + initialize Firestore Store, Branch, POS & Subscription' })
  async registerStoreOwner(
    @Body() dto: RegisterStoreOwnerDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.registerStoreOwner(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setRefreshCookie(res, session.refreshToken);
    const { refreshToken: _rt, ...publicSession } = session;
    return publicSession;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register/wholesaler')
  @ApiOperation({ summary: 'Register B2B Wholesaler via Firebase Auth + Firestore Wholesaler profile' })
  async registerWholesaler(
    @Body() dto: RegisterWholesalerDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.registerWholesaler(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setRefreshCookie(res, session.refreshToken);
    const { refreshToken: _rt, ...publicSession } = session;
    return publicSession;
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register/cashier')
  @ApiOperation({ summary: 'Provision a store-linked Cashier (requires Store Owner, Manager, or Super Admin)' })
  async registerCashier(
    @CurrentUser() caller: AuthenticatedUser,
    @Body() dto: RegisterCashierDto,
    @Req() req: Request,
  ) {
    const session = await this.authService.registerCashier(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
      caller,
    });
    const { refreshToken: _rt, ...publicSession } = session;
    return publicSession;
  }

  private detectLocale(req: Request): 'en' | 'ar' {
    const lang = String(req.headers['accept-language'] || '').trim().toLowerCase();
    return lang.startsWith('ar') ? 'ar' : 'en';
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  @ApiOperation({ summary: 'Authenticate against Firebase Auth and issue NestJS JWT + HTTP-only refresh cookie' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.login(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: extractClientIp(req),
      locale: this.detectLocale(req),
    });
    this.setRefreshCookie(res, session.refreshToken);
    const { refreshToken: _rt, ...publicSession } = session;
    return publicSession;
  }

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('cashier/verify')
  @ApiOperation({ summary: 'Verify Cashier access via Firebase Auth or Employee ID + Argon2id Shift PIN' })
  async verifyCashier(
    @Body() dto: VerifyCashierDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.verifyCashierAccess(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: extractClientIp(req),
      locale: this.detectLocale(req),
    });
    this.setRefreshCookie(res, session.refreshToken);
    const { refreshToken: _rt, ...publicSession } = session;
    return publicSession;
  }

  private assertAllowedOrigin(req: Request) {
    const origin = req.headers.origin;
    if (!origin) return;
    const allowed = this.config
      .get<string>('CORS_ORIGINS', 'http://localhost:3000')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (allowed.length > 0 && !allowed.includes(origin)) {
      throw new ForbiddenException('Origin not permitted for cookie session operation');
    }
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  @ApiOperation({ summary: 'Rotate HTTP-only refresh token with reuse detection and issue fresh JWT' })
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.assertAllowedOrigin(req);
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string;
    const session = await this.authService.refreshTokens(rawToken, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    this.setRefreshCookie(res, session.refreshToken);
    const { refreshToken: _rt, ...publicSession } = session;
    return publicSession;
  }

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  @ApiOperation({ summary: 'Invalidate backend refresh token, clear cookie, and revoke Firebase sessions' })
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    this.assertAllowedOrigin(req);
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await this.authService.logout(rawToken);
    this.clearRefreshCookie(res);
    return result;
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Post('revoke-sessions')
  @ApiOperation({ summary: 'Revoke all active backend and Firebase sessions for current user' })
  async revokeSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.revokeAllSessions(user.id);
    this.clearRefreshCookie(res);
    return result;
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('forgot-password')
  @ApiOperation({ summary: 'Verify account exists and send password reset email' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password/verify')
  @ApiOperation({ summary: 'Verify Firebase Auth password reset oobCode before password update' })
  verifyResetCode(@Body() dto: VerifyResetCodeDto) {
    return this.authService.verifyResetCode(dto);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('reset-password')
  @ApiOperation({ summary: 'Confirm Firebase Auth password reset oobCode and revoke active sessions' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Post('verify-email')
  @ApiOperation({ summary: 'Sync authenticated user email verification status from Firebase Auth' })
  verifyEmail(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.verifyEmail(user.id);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  @ApiOperation({ summary: 'Generate Firebase email verification link and deliver branded verification email' })
  resendVerification(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.resendVerificationEmail(user.id);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get current authenticated user profile, role, and store/wholesaler links' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }
}
