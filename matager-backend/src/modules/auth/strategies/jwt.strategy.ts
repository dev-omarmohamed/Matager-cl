import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AccountStatus, FIRESTORE_COLLECTIONS, UserRole } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { AuthenticatedUser } from '../../../common/decorators/auth.decorators';

export interface JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  employeeId?: string;
  storeId?: string;
  iss?: string;
  aud?: string;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly firestore: FirestoreService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_ACCESS_SECRET'),
      issuer: config.get<string>('JWT_ISSUER', 'matager-eg-api'),
      audience: config.get<string>('JWT_AUDIENCE', 'matager-eg-web'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    // PIN-authenticated store employees without a standalone Firebase User record
    // are validated directly against the Employee collection so they never inherit STORE_OWNER.
    if (payload.employeeId) {
      const emp = await this.firestore.getById<any>(
        FIRESTORE_COLLECTIONS.EMPLOYEES,
        payload.employeeId,
      );
      if (
        !emp ||
        emp.deletedAt ||
        String(emp.status || '').toUpperCase() !== AccountStatus.ACTIVE
      ) {
        throw new UnauthorizedException('Employee session is invalid or inactive');
      }
      const role = (String(emp.role || UserRole.CASHIER).toUpperCase() as UserRole);
      return {
        id: `emp:${emp.id}`,
        email: emp.email || payload.email || '',
        name: emp.name || 'Store Staff',
        role: role === UserRole.SUPER_ADMIN ? UserRole.CASHIER : role,
        storeIds: emp.storeId ? [emp.storeId] : [],
        wholesalerId: null,
        employeeId: emp.id,
        scopedStoreId: emp.storeId || payload.storeId || null,
      };
    }

    const user = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.USERS, payload.sub);
    if (!user || user.deletedAt || user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Session is invalid or account is suspended');
    }

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      role: (user.role as UserRole) || UserRole.STORE_OWNER,
      storeIds: Array.isArray(user.storeIds) ? user.storeIds : user.storeId ? [user.storeId] : [],
      wholesalerId: user.wholesalerId ?? null,
      adminRoleId: user.adminRoleId ?? null,
      adminPermissions: Array.isArray(user.adminPermissions) ? user.adminPermissions : undefined,
    };
  }
}
