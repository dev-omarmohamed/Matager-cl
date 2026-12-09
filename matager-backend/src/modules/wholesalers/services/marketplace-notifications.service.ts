import { Injectable, NotFoundException } from '@nestjs/common';
import { FIRESTORE_COLLECTIONS } from '../../../common/enums/domain.enums';
import { FirestoreService } from '../../../infrastructure/firebase/firestore.service';
import { MarketplaceNotificationType } from '../wholesalers.enums';
import { MarketplaceNotification } from '../wholesalers.types';

export interface NotifyInput {
  recipientUserId: string;
  recipientRole: 'BUYER' | 'SUPPLIER' | 'ADMIN';
  type: MarketplaceNotificationType;
  title: string;
  titleAr: string;
  body: string;
  bodyAr: string;
  href?: string;
  entityId?: string;
  dedupKey?: string;
}

@Injectable()
export class MarketplaceNotificationsService {
  constructor(private readonly firestore: FirestoreService) {}

  async notify(input: NotifyInput): Promise<MarketplaceNotification | null> {
    if (!input.recipientUserId) return null;

    if (input.dedupKey) {
      const existing = await this.firestore.query<MarketplaceNotification>(
        FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS,
        {
          filters: [
            { field: 'recipientUserId', op: '==', value: input.recipientUserId },
            { field: 'dedupKey', op: '==', value: input.dedupKey },
          ],
          limit: 1,
        },
      );
      if (existing.length > 0) return existing[0];
    }

    return this.firestore.create<Omit<MarketplaceNotification, 'id' | 'createdAt'>>(
      FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS,
      {
        recipientUserId: input.recipientUserId,
        recipientRole: input.recipientRole,
        type: input.type,
        title: input.title,
        titleAr: input.titleAr,
        body: input.body,
        bodyAr: input.bodyAr,
        href: input.href || null,
        entityId: input.entityId || null,
        read: false,
        dedupKey: input.dedupKey || null,
      },
    ) as Promise<MarketplaceNotification>;
  }

  async listForUser(userId: string, unreadOnly = false): Promise<{
    items: MarketplaceNotification[];
    unreadCount: number;
  }> {
    const all = await this.firestore.query<MarketplaceNotification>(
      FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS,
      {
        filters: [{ field: 'recipientUserId', op: '==', value: userId }],
        limit: 100,
      },
    );
    const sorted = [...all].sort((a, b) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
    );
    const unreadCount = sorted.filter((n) => !n.read).length;
    const items = unreadOnly ? sorted.filter((n) => !n.read) : sorted;
    return { items, unreadCount };
  }

  async markRead(userId: string, notificationId: string): Promise<MarketplaceNotification> {
    const existing = await this.firestore.getById<MarketplaceNotification>(
      FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS,
      notificationId,
    );
    if (!existing || existing.recipientUserId !== userId) {
      throw new NotFoundException('Notification not found');
    }
    await this.firestore.update(FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS, existing.id, {
      read: true,
    });
    return { ...existing, read: true };
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const unread = await this.firestore.query<MarketplaceNotification>(
      FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS,
      {
        filters: [
          { field: 'recipientUserId', op: '==', value: userId },
          { field: 'read', op: '==', value: false },
        ],
        limit: 200,
      },
    );
    await Promise.all(
      unread.map((n) =>
        this.firestore.update(FIRESTORE_COLLECTIONS.MARKETPLACE_NOTIFICATIONS, n.id, { read: true }),
      ),
    );
    return { updated: unread.length };
  }
}
