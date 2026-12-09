import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FIRESTORE_COLLECTIONS, UserRole } from '../../common/enums/domain.enums';
import { FirebaseAdminService } from '../../infrastructure/firebase/firebase-admin.service';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';

export interface UploadedFileResult {
  id: string;
  objectKey: string;
  publicUrl: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
}

const ALLOWED_MIME_TYPES: Record<string, { ext: string; magic: number[][] }> = {
  'image/jpeg': { ext: '.jpg', magic: [[0xff, 0xd8, 0xff]] },
  'image/png': { ext: '.png', magic: [[0x89, 0x50, 0x4e, 0x47]] },
  'image/webp': { ext: '.webp', magic: [[0x52, 0x49, 0x46, 0x46]] },
  'application/pdf': { ext: '.pdf', magic: [[0x25, 0x50, 0x44, 0x46]] },
};

@Injectable()
export class StorageService {
  private readonly driver: string;
  private readonly localDir: string;
  private readonly cdnBaseUrl: string;
  private readonly maxBytes: number;
  private readonly signingSecret: string;

  constructor(
    private readonly firestore: FirestoreService,
    private readonly firebaseAdmin: FirebaseAdminService,
    config: ConfigService,
  ) {
    this.driver = config.get<string>('STORAGE_DRIVER', 'firebase');
    this.localDir = path.resolve(config.get<string>('STORAGE_LOCAL_DIR', './uploads'));
    this.cdnBaseUrl = config.get<string>('CDN_BASE_URL', 'http://localhost:4000/uploads').replace(/\/$/, '');
    this.maxBytes = config.get<number>('MAX_UPLOAD_SIZE_MB', 10) * 1024 * 1024;
    this.signingSecret = config.get<string>('JWT_ACCESS_SECRET', 'matager-storage-secret');
  }

  private validateMagicBytes(buffer: Buffer, mimeType: string): string {
    const spec = ALLOWED_MIME_TYPES[mimeType];
    if (!spec) {
      throw new BadRequestException(
        `Unsupported MIME type "${mimeType}". Allowed: ${Object.keys(ALLOWED_MIME_TYPES).join(', ')}`,
      );
    }
    const matches = spec.magic.some((sig) =>
      sig.every((byte, idx) => buffer.length > idx && buffer[idx] === byte),
    );
    if (!matches) {
      throw new BadRequestException('File contents do not match declared MIME type');
    }
    return spec.ext;
  }

  private sanitizeSegment(seg: string): string {
    return seg.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || 'general';
  }

  getPublicUrl(objectKey: string): string {
    return `${this.cdnBaseUrl}/${objectKey.replace(/\\/g, '/')}`;
  }

  async getSignedUrl(objectKey: string, expiresInSeconds = 300): Promise<string> {
    if (this.driver === 'firebase' && this.firebaseAdmin.isConfigured) {
      const bucket = this.firebaseAdmin.storage.bucket();
      const [url] = await bucket.file(objectKey).getSignedUrl({
        action: 'read',
        expires: Date.now() + expiresInSeconds * 1000,
      });
      return url;
    }
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${objectKey}:${expires}`)
      .digest('hex');
    return `${this.getPublicUrl(objectKey)}?expires=${expires}&sig=${sig}`;
  }

  async handleUpload(
    user: AuthenticatedUser,
    file: Express.Multer.File,
    opts: { storeId?: string; folder?: string; isPublic?: boolean },
  ): Promise<UploadedFileResult> {
    if (!file || !file.buffer) throw new BadRequestException('No file provided');
    if (file.size > this.maxBytes) {
      throw new BadRequestException(`File exceeds maximum size of ${this.maxBytes / (1024 * 1024)}MB`);
    }

    const ext = this.validateMagicBytes(file.buffer, file.mimetype);

    // Prevent multi-tenant upload IDOR when a storeId is specified
    if (opts.storeId && user.role !== UserRole.SUPER_ADMIN) {
      const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, opts.storeId);
      const isOwner = Boolean(store && (store.ownerId === user.id || store.owner_id === user.id));
      if (!isOwner) {
        const members = await this.firestore.query<any>(FIRESTORE_COLLECTIONS.EMPLOYEES, {
          filters: [
            { field: 'storeId', op: '==', value: opts.storeId },
            { field: 'userId', op: '==', value: user.id },
          ],
          limit: 1,
        });
        const isActiveMember =
          members.length > 0 && String(members[0].status || '').toUpperCase() === 'ACTIVE';
        if (!isActiveMember) {
          throw new ForbiddenException('You are not authorized to upload files to this store');
        }
      }
    }
    const folder = this.sanitizeSegment(opts.folder || 'products');
    const tenant = this.sanitizeSegment(opts.storeId || user.id);
    const objectKey = `${tenant}/${folder}/${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;

    let publicUrl = this.getPublicUrl(objectKey);
    if (this.driver === 'firebase' && this.firebaseAdmin.isConfigured) {
      const bucket = this.firebaseAdmin.storage.bucket();
      const fbFile = bucket.file(objectKey);
      await fbFile.save(file.buffer, {
        contentType: file.mimetype,
        metadata: { cacheControl: 'public, max-age=31536000, immutable' },
      });
      if (opts.isPublic !== false) {
        await fbFile.makePublic().catch(() => null);
        publicUrl = fbFile.publicUrl();
      }
    } else {
      const safePath = path.resolve(this.localDir, objectKey);
      if (!safePath.startsWith(this.localDir)) throw new BadRequestException('Invalid storage path');
      await fs.mkdir(path.dirname(safePath), { recursive: true });
      await fs.writeFile(safePath, file.buffer);
    }

    const record = await this.firestore.create(FIRESTORE_COLLECTIONS.STORED_FILES, {
      storeId: opts.storeId || null,
      uploadedById: user.id,
      objectKey,
      originalName: file.originalname.slice(0, 180),
      mimeType: file.mimetype,
      sizeBytes: file.size,
      isPublic: opts.isPublic ?? true,
      driver: this.driver,
      publicUrl,
    });

    return {
      id: record.id,
      objectKey,
      publicUrl,
      url: publicUrl,
      mimeType: file.mimetype,
      sizeBytes: file.size,
    };
  }

  async getSignedDownload(user: AuthenticatedUser, fileId: string) {
    const record = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORED_FILES, fileId);
    if (!record) throw new NotFoundException('File not found');
    if (
      !record.isPublic &&
      record.uploadedById !== user.id &&
      user.role !== UserRole.SUPER_ADMIN
    ) {
      let allowed = false;
      if (record.storeId) {
        const store = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORES, record.storeId);
        if (store && (store.ownerId === user.id || store.owner_id === user.id)) {
          allowed = true;
        }
      }
      if (!allowed) {
        throw new ForbiddenException('Not authorized to access this private file');
      }
    }
    const url = await this.getSignedUrl(record.objectKey, 300);
    return { id: record.id, url, expiresInSeconds: 300 };
  }

  async removeFile(user: AuthenticatedUser, fileId: string) {
    const record = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.STORED_FILES, fileId);
    if (!record) throw new NotFoundException('File not found');
    if (record.uploadedById !== user.id && user.role !== UserRole.SUPER_ADMIN) {
      throw new BadRequestException('Not authorized to delete this file');
    }

    if (record.driver === 'firebase' && this.firebaseAdmin.isConfigured) {
      await this.firebaseAdmin.storage.bucket().file(record.objectKey).delete().catch(() => null);
    } else {
      const safePath = path.resolve(this.localDir, record.objectKey);
      if (safePath.startsWith(this.localDir)) {
        await fs.unlink(safePath).catch(() => null);
      }
    }
    await this.firestore.delete(FIRESTORE_COLLECTIONS.STORED_FILES, record.id);
    return { deleted: true, id: record.id };
  }
}
