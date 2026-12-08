import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../common/enums/domain.enums';
import { FirestoreService } from '../../infrastructure/firebase/firestore.service';
import { encryptSensitiveString } from '../../common/utils/crypto.util';

@Injectable()
export class TrackingService {
  constructor(private readonly firestore: FirestoreService) {}

  private sanitize(pixel: any) {
    const { accessTokenEncrypted, ...rest } = pixel;
    return { ...rest, hasAccessToken: Boolean(accessTokenEncrypted) };
  }

  async list(storeId: string) {
    const pixels = await this.firestore.query(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, {
      filters: [{ field: 'storeId', op: '==', value: storeId }],
      limit: 50,
    });
    return pixels.map((p) => this.sanitize(p));
  }

  async create(storeId: string, data: Record<string, any>) {
    const created = await this.firestore.create(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, {
      storeId,
      platform: data.platform || 'meta',
      name: data.name || 'Store Pixel',
      pixelId: data.pixelId || '',
      enabled: data.enabled ?? true,
      serverSideEnabled: data.serverSideEnabled ?? false,
      accessTokenEncrypted: data.accessToken ? encryptSensitiveString(data.accessToken) : null,
      testEventCode: data.testEventCode || null,
      events: data.events || ['PageView', 'ViewContent', 'AddToCart', 'Purchase'],
      parameters: data.parameters || ['value', 'currency', 'content_ids'],
      advancedMatching: data.advancedMatching || null,
    });
    return this.sanitize(created);
  }

  async update(storeId: string, pixelId: string, data: Record<string, any>) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, pixelId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('Tracking pixel not found');

    const updates: Record<string, unknown> = { ...data };
    if (data.accessToken) {
      updates.accessTokenEncrypted = encryptSensitiveString(data.accessToken);
      delete updates.accessToken;
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, existing.id, updates);
    return this.sanitize(await this.firestore.getById(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, existing.id));
  }

  async remove(storeId: string, pixelId: string) {
    const existing = await this.firestore.getById<any>(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, pixelId);
    if (!existing || existing.storeId !== storeId) throw new NotFoundException('Tracking pixel not found');
    await this.firestore.delete(FIRESTORE_COLLECTIONS.TRACKING_PIXELS, existing.id);
    return { deleted: true, id: existing.id };
  }
}
