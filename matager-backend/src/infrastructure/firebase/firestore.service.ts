import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { FirebaseAdminService } from './firebase-admin.service';

export interface FirestoreFilter {
  field: string;
  op: admin.firestore.WhereFilterOp;
  value: unknown;
}

export interface FirestoreQueryOptions {
  filters?: FirestoreFilter[];
  orderBy?: { field: string; direction?: 'asc' | 'desc' };
  limit?: number;
  offset?: number;
}

interface AdapterDocRef {
  __collection: string;
  id: string;
  get: () => Promise<{ exists: boolean; id: string; data: () => Record<string, any> | undefined }>;
  set: (data: Record<string, any>, opts?: { merge?: boolean }) => Promise<void>;
  update: (updates: Record<string, any>) => Promise<void>;
  delete: () => Promise<void>;
}

const RTDB_ROOT = 'matager_backend';

function sanitizeRtdbKey(key: string): string {
  return String(key).replace(/[.#$\[\]\/]/g, '_');
}

/**
 * Reusable Cloud Firestore Data-Access Service.
 * Encapsulates CRUD, indexed queries, batch writes, and ACID transactions.
 *
 * Storage backends (automatic selection):
 * 1. Cloud Firestore (default when `(default)` Firestore database or FIRESTORE_EMULATOR_HOST is active)
 * 2. Live Firebase Realtime Database (`/matager_backend/<collection>/<docId>`) when Cloud Firestore
 *    `(default)` is not yet provisioned in the Firebase project but FIREBASE_DATABASE_URL is live
 * 3. Isolated in-memory store ONLY in non-production Auth-Emulator-only local testing
 */
@Injectable()
export class FirestoreService {
  private readonly logger = new Logger(FirestoreService.name);
  private readonly memoryStore = new Map<string, Map<string, Record<string, any>>>();
  private loggedMemoryFallback = false;

  constructor(private readonly firebaseAdmin: FirebaseAdminService) {}

  private useRtdb(): boolean {
    return this.firebaseAdmin.isUsingRtdbFallback;
  }

  private isFirestoreNotFoundError(err: unknown): boolean {
    if (!err || typeof err !== 'object') return false;
    const e = err as { code?: string | number; message?: string };
    const code = String(e.code ?? '').toLowerCase();
    const message = String(e.message ?? '');
    return code === '5' || code === 'not-found' || message.includes('NOT_FOUND');
  }

  private tryActivateRtdbFallback(err: unknown): boolean {
    if (!this.isFirestoreNotFoundError(err)) return false;
    return this.firebaseAdmin.activateRtdbFallback('Firestore NOT_FOUND at runtime');
  }

  private useMemoryStore(): boolean {
    if (this.firebaseAdmin.isAuthEmulatorOnly) {
      if (!this.loggedMemoryFallback) {
        this.loggedMemoryFallback = true;
        this.logger.warn(
          'FIRESTORE_EMULATOR_HOST not set while FIREBASE_AUTH_EMULATOR_HOST is active — using isolated in-memory Firestore store for local testing.',
        );
      }
      return true;
    }
    return false;
  }

  private rtdbRef(collectionName: string, id?: string): admin.database.Reference {
    const colPath = `${RTDB_ROOT}/${sanitizeRtdbKey(collectionName)}`;
    return id
      ? this.firebaseAdmin.database.ref(`${colPath}/${sanitizeRtdbKey(id)}`)
      : this.firebaseAdmin.database.ref(colPath);
  }

  private getMemCollection(name: string): Map<string, Record<string, any>> {
    let col = this.memoryStore.get(name);
    if (!col) {
      col = new Map<string, Record<string, any>>();
      this.memoryStore.set(name, col);
    }
    return col;
  }

  private makeAdapterDocRef(collectionName: string, id: string): AdapterDocRef {
    return {
      __collection: collectionName,
      id,
      get: async () => {
        const data = await this.getById<Record<string, any>>(collectionName, id);
        return {
          exists: Boolean(data),
          id,
          data: () => (data ? { ...data } : undefined),
        };
      },
      set: async (data: Record<string, any>, opts?: { merge?: boolean }) => {
        await this.set(collectionName, id, data, Boolean(opts?.merge));
      },
      update: async (updates: Record<string, any>) => {
        await this.update(collectionName, id, updates);
      },
      delete: async () => {
        await this.delete(collectionName, id);
      },
    };
  }

  get db(): admin.firestore.Firestore {
    return this.firebaseAdmin.firestore;
  }

  collection(name: string): admin.firestore.CollectionReference {
    if (this.useRtdb() || this.useMemoryStore()) {
      return {
        doc: (id?: string) => {
          const docId =
            id || `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
          return this.makeAdapterDocRef(name, docId);
        },
      } as unknown as admin.firestore.CollectionReference;
    }
    return this.db.collection(name);
  }

  async getById<T = Record<string, any>>(
    collectionName: string,
    id: string,
  ): Promise<(T & { id: string }) | null> {
    if (this.useRtdb()) {
      const snap = await this.rtdbRef(collectionName, id).once('value');
      if (!snap.exists()) return null;
      const val = snap.val();
      if (!val || typeof val !== 'object') return null;
      return { id, ...(val as T) };
    }
    if (this.useMemoryStore()) {
      const doc = this.getMemCollection(collectionName).get(id);
      return doc ? ({ id, ...doc } as T & { id: string }) : null;
    }
    try {
      const snap = await this.collection(collectionName).doc(id).get();
      if (!snap.exists) return null;
      return { id: snap.id, ...(snap.data() as T) };
    } catch (err) {
      if (this.tryActivateRtdbFallback(err)) {
        return this.getById<T>(collectionName, id);
      }
      throw err;
    }
  }

  async set<T extends Record<string, any>>(
    collectionName: string,
    id: string,
    data: T,
    merge = false,
  ): Promise<T & { id: string }> {
    const clean = this.stripUndefined(data);
    if (this.useRtdb()) {
      const ref = this.rtdbRef(collectionName, id);
      if (merge) {
        await ref.update(clean);
      } else {
        await ref.set(clean);
      }
      return { id, ...clean };
    }
    if (this.useMemoryStore()) {
      const col = this.getMemCollection(collectionName);
      if (merge && col.has(id)) {
        col.set(id, { ...col.get(id), ...clean });
      } else {
        col.set(id, { ...clean });
      }
      return { id, ...clean };
    }
    try {
      await this.collection(collectionName).doc(id).set(clean, { merge });
      return { id, ...clean };
    } catch (err) {
      if (this.tryActivateRtdbFallback(err)) {
        return this.set<T>(collectionName, id, data, merge);
      }
      throw err;
    }
  }

  async create<T extends Record<string, any>>(
    collectionName: string,
    data: T,
    customId?: string,
  ): Promise<T & { id: string }> {
    const ref = customId
      ? this.collection(collectionName).doc(customId)
      : this.collection(collectionName).doc();
    const now = new Date().toISOString();
    const payload = this.stripUndefined({
      ...data,
      id: ref.id,
      createdAt: data.createdAt || now,
      updatedAt: now,
    });
    if (this.useRtdb()) {
      await this.rtdbRef(collectionName, ref.id).set(payload);
      return payload as T & { id: string };
    }
    if (this.useMemoryStore()) {
      this.getMemCollection(collectionName).set(ref.id, { ...payload });
      return payload as T & { id: string };
    }
    try {
      await ref.set(payload);
      return payload as T & { id: string };
    } catch (err) {
      if (this.tryActivateRtdbFallback(err)) {
        return this.create<T>(collectionName, data, ref.id);
      }
      throw err;
    }
  }

  async update<T extends Record<string, any>>(
    collectionName: string,
    id: string,
    updates: Partial<T>,
  ): Promise<void> {
    const clean = this.stripUndefined({
      ...updates,
      updatedAt: new Date().toISOString(),
    });
    if (this.useRtdb()) {
      await this.rtdbRef(collectionName, id).update(clean);
      return;
    }
    if (this.useMemoryStore()) {
      const col = this.getMemCollection(collectionName);
      const existing = col.get(id);
      if (existing) {
        col.set(id, { ...existing, ...clean });
      }
      return;
    }
    try {
      await this.collection(collectionName).doc(id).update(clean);
    } catch (err) {
      if (this.tryActivateRtdbFallback(err)) {
        return this.update<T>(collectionName, id, updates);
      }
      throw err;
    }
  }

  async delete(collectionName: string, id: string): Promise<void> {
    if (this.useRtdb()) {
      await this.rtdbRef(collectionName, id).remove();
      return;
    }
    if (this.useMemoryStore()) {
      this.getMemCollection(collectionName).delete(id);
      return;
    }
    try {
      await this.collection(collectionName).doc(id).delete();
    } catch (err) {
      if (this.tryActivateRtdbFallback(err)) {
        return this.delete(collectionName, id);
      }
      throw err;
    }
  }

  async query<T = Record<string, any>>(
    collectionName: string,
    options: FirestoreQueryOptions = {},
  ): Promise<Array<T & { id: string }>> {
    if (this.useRtdb() || this.useMemoryStore()) {
      let rows: Array<Record<string, any>> = [];
      if (this.useRtdb()) {
        const snap = await this.rtdbRef(collectionName).once('value');
        const val = snap.val();
        if (val && typeof val === 'object') {
          rows = Object.entries(val as Record<string, Record<string, any>>).map(([key, data]) => ({
            id: data?.id || key,
            ...data,
          }));
        }
      } else {
        rows = Array.from(this.getMemCollection(collectionName).entries()).map(([id, data]) => ({
          id,
          ...data,
        }));
      }
      return this.applyInMemoryQueryOptions<T>(rows, options);
    }

    let q: admin.firestore.Query = this.collection(collectionName);
    if (options.filters) {
      for (const f of options.filters) {
        q = q.where(f.field, f.op, f.value);
      }
    }
    if (options.orderBy) {
      q = q.orderBy(options.orderBy.field, options.orderBy.direction || 'desc');
    }
    if (options.offset && options.offset > 0) {
      q = q.offset(options.offset);
    }
    if (options.limit && options.limit > 0) {
      q = q.limit(options.limit);
    }
    try {
      const snap = await q.get();
      return snap.docs.map((doc) => ({ id: doc.id, ...(doc.data() as T) }));
    } catch (err) {
      if (this.tryActivateRtdbFallback(err)) {
        return this.query<T>(collectionName, options);
      }
      throw err;
    }
  }

  async findOne<T = Record<string, any>>(
    collectionName: string,
    field: string,
    value: unknown,
  ): Promise<(T & { id: string }) | null> {
    const results = await this.query<T>(collectionName, {
      filters: [{ field, op: '==', value }],
      limit: 1,
    });
    return results[0] || null;
  }

  async runTransaction<T>(fn: (tx: admin.firestore.Transaction) => Promise<T>): Promise<T> {
    if (this.useRtdb() || this.useMemoryStore()) {
      const adapterTx = {
        get: async (ref: AdapterDocRef) => ref.get(),
        set: (ref: AdapterDocRef, data: Record<string, any>, opts?: { merge?: boolean }) => {
          void ref.set(this.stripUndefined(data), opts);
          return adapterTx;
        },
        update: (ref: AdapterDocRef, updates: Record<string, any>) => {
          void ref.update(this.stripUndefined(updates));
          return adapterTx;
        },
        delete: (ref: AdapterDocRef) => {
          void ref.delete();
          return adapterTx;
        },
      };
      return fn(adapterTx as unknown as admin.firestore.Transaction);
    }
    try {
      return await this.db.runTransaction(fn);
    } catch (err) {
      if (this.tryActivateRtdbFallback(err)) {
        return this.runTransaction(fn);
      }
      throw err;
    }
  }

  batch(): admin.firestore.WriteBatch {
    if (this.useRtdb() || this.useMemoryStore()) {
      const ops: Array<() => Promise<void>> = [];
      const adapterBatch = {
        set: (ref: AdapterDocRef, data: Record<string, any>, opts?: { merge?: boolean }) => {
          ops.push(() => ref.set(this.stripUndefined(data), opts));
          return adapterBatch;
        },
        update: (ref: AdapterDocRef, updates: Record<string, any>) => {
          ops.push(() => ref.update(this.stripUndefined(updates)));
          return adapterBatch;
        },
        delete: (ref: AdapterDocRef) => {
          ops.push(() => ref.delete());
          return adapterBatch;
        },
        commit: async () => {
          for (const op of ops) {
            await op();
          }
          return [];
        },
      };
      return adapterBatch as unknown as admin.firestore.WriteBatch;
    }
    return this.db.batch();
  }

  private applyInMemoryQueryOptions<T>(
    rows: Array<Record<string, any>>,
    options: FirestoreQueryOptions,
  ): Array<T & { id: string }> {
    let result = rows;
    if (options.filters) {
      for (const f of options.filters) {
        result = result.filter((row) => this.matchesFilter(row[f.field], f.op, f.value));
      }
    }
    if (options.orderBy) {
      const { field, direction = 'desc' } = options.orderBy;
      result.sort((a, b) => {
        const av = a[field];
        const bv = b[field];
        if (av === bv) return 0;
        const cmp = av > bv ? 1 : -1;
        return direction === 'asc' ? cmp : -cmp;
      });
    }
    if (options.offset && options.offset > 0) {
      result = result.slice(options.offset);
    }
    if (options.limit && options.limit > 0) {
      result = result.slice(0, options.limit);
    }
    return result as Array<T & { id: string }>;
  }

  private matchesFilter(
    actual: unknown,
    op: admin.firestore.WhereFilterOp,
    expected: unknown,
  ): boolean {
    switch (op) {
      case '==':
        return actual === expected;
      case '!=':
        return actual !== expected;
      case '<':
        return (actual as any) < (expected as any);
      case '<=':
        return (actual as any) <= (expected as any);
      case '>':
        return (actual as any) > (expected as any);
      case '>=':
        return (actual as any) >= (expected as any);
      case 'in':
        return Array.isArray(expected) && expected.includes(actual);
      case 'array-contains':
        return Array.isArray(actual) && actual.includes(expected);
      default:
        return false;
    }
  }

  private stripUndefinedValue(val: unknown): unknown {
    if (val === null || val === undefined || typeof val !== 'object') {
      return val;
    }
    if (
      val instanceof Date ||
      Buffer.isBuffer(val) ||
      val instanceof Uint8Array ||
      typeof (val as Record<string, unknown>).toMillis === 'function' ||
      typeof (val as Record<string, unknown>).isEqual === 'function'
    ) {
      return val;
    }
    if (Array.isArray(val)) {
      return val
        .filter((item) => item !== undefined)
        .map((item) => this.stripUndefinedValue(item));
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = this.stripUndefinedValue(v);
      }
    }
    return out;
  }

  private stripUndefined<T extends Record<string, any>>(obj: T): T {
    return this.stripUndefinedValue(obj) as T;
  }
}
