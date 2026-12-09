import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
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
  ConfirmEmailVerificationDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterCashierDto,
  RegisterCustomerDto,
  RegisterStoreOwnerDto,
  RegisterWholesalerDto,
  RequestEmailVerificationDto,
  ResetPasswordDto,
  UpdateSessionDto,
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

  private setRefreshCookie(
    res: Response,
    token: string,
    options?: { rememberDevice?: boolean; expiresAt?: string },
  ) {
    const isSecure =
      this.config.get<string>('COOKIE_SECURE') === 'true' ||
      this.config.get<string>('NODE_ENV') === 'production';
    const domain = this.config.get<string>('COOKIE_DOMAIN') || undefined;
    const rememberDevice = options?.rememberDevice !== false;

    const cookieOptions: {
      httpOnly: boolean;
      secure: boolean;
      sameSite: 'lax';
      path: string;
      domain?: string;
      maxAge?: number;
    } = {
      httpOnly: true,
      secure: isSecure,
      sameSite: 'lax',
      path: this.getCookiePath(),
      domain,
    };

    // Only set maxAge for remembered devices; omitting maxAge issues a true browser session cookie
    if (rememberDevice) {
      const ttlDays = this.config.get<number>('JWT_REFRESH_TTL_DAYS', 30);
      const defaultMaxAge = ttlDays * 24 * 60 * 60 * 1000;
      if (options?.expiresAt) {
        const remaining = new Date(options.expiresAt).getTime() - Date.now();
        cookieOptions.maxAge = Number.isFinite(remaining) && remaining > 0 ? remaining : defaultMaxAge;
      } else {
        cookieOptions.maxAge = defaultMaxAge;
      }
    }

    res.cookie(REFRESH_COOKIE_NAME, token, cookieOptions);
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
      locale: this.detectLocale(req),
    });
    this.setRefreshCookie(res, session.refreshToken, session.session);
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
      locale: this.detectLocale(req),
    });
    this.setRefreshCookie(res, session.refreshToken, session.session);
    const { refreshToken: _rt, ...publicSession } = session;
    return publicSession;
  }

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('register/customer')
  @ApiOperation({ summary: 'Register a Storefront Customer via Firebase Auth + Firestore User profile' })
  async registerCustomer(
    @Body() dto: RegisterCustomerDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const session = await this.authService.registerCustomer(dto, {
      userAgent: req.headers['user-agent'],
      ipAddress: extractClientIp(req),
      locale: this.detectLocale(req),
    });
    this.setRefreshCookie(res, session.refreshToken, session.session);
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
    this.setRefreshCookie(res, session.refreshToken, session.session);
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
    this.setRefreshCookie(res, session.refreshToken, session.session);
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
      ipAddress: extractClientIp(req),
    });
    this.setRefreshCookie(res, session.refreshToken, session.session);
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

  @ApiBearerAuth()
  @Get('sessions')
  @ApiOperation({ summary: 'List all active and remembered device sessions for current user' })
  async listSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    return this.authService.listActiveSessions(user.id, rawToken);
  }

  @ApiBearerAuth()
  @Patch('sessions/:familyId')
  @ApiOperation({ summary: 'Rename a device session or toggle its 30-day remembered status' })
  async updateSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('familyId') familyId: string,
    @Body() dto: UpdateSessionDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await this.authService.updateSession(user.id, familyId, dto, rawToken);
    if (result.isCurrent && dto.rememberDevice !== undefined && rawToken) {
      this.setRefreshCookie(res, rawToken, {
        rememberDevice: result.session.rememberDevice,
        expiresAt: result.session.expiresAt,
      });
    }
    return result.session;
  }

  @ApiBearerAuth()
  @Delete('sessions/:familyId')
  @ApiOperation({ summary: 'Revoke a specific active or remembered device session' })
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('familyId') familyId: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    const result = await this.authService.revokeSession(user.id, familyId, rawToken);
    if (result.wasCurrent) {
      this.clearRefreshCookie(res);
    }
    return result;
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Post('sessions/revoke-others')
  @ApiOperation({ summary: 'Revoke all other active device sessions while keeping the current device signed in' })
  async revokeOtherSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const rawToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    return this.authService.revokeOtherSessions(user.id, rawToken);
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

  @Public()
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('verify-email/confirm')
  @ApiOperation({ summary: 'Confirm email verification token (public; works logged-in or logged-out)' })
  confirmEmailVerification(@Body() dto: ConfirmEmailVerificationDto) {
    return this.authService.confirmEmailVerification(dto);
  }

  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @Post('verify-email')
  @ApiOperation({ summary: 'Sync authenticated user email verification status between Firestore and Firebase Auth' })
  verifyEmail(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.verifyEmail(user.id);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification')
  @ApiOperation({ summary: 'Issue a fresh verification token and deliver branded verification email (60s cooldown)' })
  resendVerification(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.authService.resendVerificationEmail(user.id, this.detectLocale(req));
  }

  @Public()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('resend-verification/public')
  @ApiOperation({ summary: 'Request a fresh verification email by address (non-enumerating, rate-limited)' })
  requestPublicVerificationResend(@Body() dto: RequestEmailVerificationDto, @Req() req: Request) {
    return this.authService.requestPublicVerificationResend(dto, this.detectLocale(req));
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get current authenticated user profile, role, and store/wholesaler links' })
  getMe(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.getMe(user.id);
  }
}
