import { Injectable, NotFoundException } from '@nestjs/common';
import { AccountStatus, FIRESTORE_COLLECTIONS, UserRole } from '../../common/enums/domain.enums';
import { FirebaseAdminService } from '../../infrastructure/firebase/firebase-admin.service';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { hashSecret } from '../../common/utils/crypto.util';

@Injectable()
export class TeamService {
  constructor(
    private readonly firestore: FirestoreService,
    private readonly firebaseAdmin: FirebaseAdminService,
  ) {}

  async list(storeId: string) {
    const members = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 100,
    });
    return members.map(({ pinHash, ...safe }) => ({ ...safe, hasPin: Boolean(pinHash) }));
  }

  async create(
    storeId: string,
    data: {
      name: string;
      email: string;
      password?: string;
      role?: string;
      permissions?: string[];
      pin?: string;
      posNodeScope?: 'all' | 'dedicated';
      posNodeId?: string;
      shiftStart?: string;
      shiftEnd?: string;
    },
  ) {
    const email = data.email.trim().toLowerCase();
    const role = data.role || 'Cashier';
    const isCashier = role.toLowerCase() === 'cashier';
    const permissions =
      data.permissions && data.permissions.length > 0
        ? data.permissions
        : isCashier
          ? ['POS Register']
          : ['Orders', 'Products'];

    const initials =
      data.name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join('')
        .slice(0, 2)
        .toUpperCase() || 'TM';

    const pinHash = data.pin ? await hashSecret(data.pin) : null;
    const employeeId = `EMP-${Date.now().toString().slice(-4)}`;

    let userId: string | null = null;
    if (data.password && data.password.length >= 6 && this.firebaseAdmin.isConfigured) {
      try {
        const fbUser = await this.firebaseAdmin.auth.createUser({
          email,
          password: data.password,
          displayName: data.name.trim(),
        });
        userId = fbUser.uid;
        await this.firestore.set(FIRESTORE_COLLECTIONS.USERS, fbUser.uid, {
          id: fbUser.uid,
          email,
          name: data.name.trim(),
          role: isCashier ? UserRole.CASHIER : UserRole.MANAGER,
          status: AccountStatus.ACTIVE,
          storeId,
          storeIds: [storeId],
          createdAt: new Date().toISOString(),
        });
      } catch {
        const existing = await this.firestore.findOne<any>(FIRESTORE_COLLECTIONS.USERS, 'email', email);
        userId = existing?.id || null;
      }
    }

    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.EMPLOYEES, {
      storeId,
      userId,
      employeeId,
      name: data.name.trim(),
      email,
      initials,
      role,
      permissions,
      pinHash,
      posNodeScope: data.posNodeScope || 'all',
      posNodeId: data.posNodeScope === 'dedicated' ? data.posNodeId || 'TERM-01' : 'ALL',
      shiftStart: data.shiftStart || '09:00',
      shiftEnd: data.shiftEnd || '17:00',
      status: AccountStatus.ACTIVE,
    });

    const { pinHash: _p, ...safe } = created;
    return { ...safe, hasPin: Boolean(_p) };
  }

  async update(
    storeId: string,
    memberId: string,
    data: {
      name?: string;
      role?: string;
      permissions?: string[];
      pin?: string;
      posNodeScope?: 'all' | 'dedicated';
      posNodeId?: string;
      shiftStart?: string;
      shiftEnd?: string;
      status?: string;
    },
  ) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, memberId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('Team member not found');

    const patch: Record<string, unknown> = {};
    if (data.name !== undefined) patch.name = data.name.trim();
    if (data.role !== undefined) patch.role = data.role;
    if (data.permissions !== undefined) patch.permissions = data.permissions;
    if (data.posNodeScope !== undefined) patch.posNodeScope = data.posNodeScope;
    if (data.posNodeId !== undefined) patch.posNodeId = data.posNodeId;
    if (data.shiftStart !== undefined) patch.shiftStart = data.shiftStart;
    if (data.shiftEnd !== undefined) patch.shiftEnd = data.shiftEnd;
    if (data.status !== undefined) patch.status = data.status;
    if (data.pin) patch.pinHash = await hashSecret(data.pin);

    await this.firestore.update(FIRESTORE_COLLECTIONS.EMPLOYEES, existing.id, patch);
    const updated = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, existing.id);
    const { pinHash: _p, ...safe } = updated;
    return { ...safe, hasPin: Boolean(_p) };
  }

  async remove(storeId: string, memberId: string) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, memberId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('Team member not found');
    await this.firestore.delete(FIRESTORE_COLLECTIONS.EMPLOYEES, existing.id);
    return { deleted: true, id: existing.id };
  }
}
