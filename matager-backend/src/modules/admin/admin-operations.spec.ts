import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { PaymentStatus, StoreStatus, UserRole } from '../../common/enums/domain.enums';
import { AuthenticatedUser } from '../../common/decorators/auth.decorators';
import { AdminAuditService } from './services/admin-audit.service';
import { AdminFinanceService } from './services/admin-finance.service';
import { AdminMerchantsService, computeMerchantHealth } from './services/admin-merchants.service';
import { AdminOperationsService } from './services/admin-operations.service';

const superAdmin: AuthenticatedUser = {
  id: 'sa_1',
  email: 'owner@matager.eg',
  name: 'Platform Owner',
  role: UserRole.SUPER_ADMIN,
};

const financeAdmin: AuthenticatedUser = {
  id: 'fin_1',
  email: 'fin@matager.eg',
  name: 'Finance Admin',
  role: UserRole.FINANCE,
};

describe('Super Admin Core Business Logic & Governance', () => {
  describe('AdminAuditService', () => {
    it('redacts sensitive secrets from audit metadata before persisting', async () => {
      const createdPayloads: Record<string, unknown>[] = [];
      const mockFirestore = {
        create: jest.fn().mockImplementation((_col, data) => {
          createdPayloads.push(data);
          return Promise.resolve({ id: 'aud_1', ...data });
        }),
      };
      const audit = new AdminAuditService(mockFirestore as never);

      await audit.recordAudit({
        actor: superAdmin,
        action: 'TEST_SECRET_SANITIZATION',
        entityType: 'PlatformSetting',
        details: {
          safeKey: 'ok',
          apiKey: 'sk_live_secret_123',
          nested: { password: 'plain_password', pinHash: 'argon2_hash' },
        },
      });

      expect(createdPayloads).toHaveLength(1);
      const details = createdPayloads[0].details as Record<string, unknown>;
      expect(details.safeKey).toBe('ok');
      expect(details.apiKey).toBe('[REDACTED]');
      expect((details.nested as Record<string, unknown>).password).toBe('[REDACTED]');
      expect((details.nested as Record<string, unknown>).pinHash).toBe('[REDACTED]');
    });
  });

  describe('AdminMerchantsService & Merchant Health', () => {
    it('computes transparent merchant health score and onboarding progress', () => {
      const healthy = computeMerchantHealth({
        store: {
          id: 'st_1',
          name: 'Cairo Couture',
          city: 'Cairo',
          ownerId: 'u_1',
          status: StoreStatus.ACTIVE,
          isPublished: true,
        },
        productsCount: 25,
        ordersCount: 12,
        posCount: 2,
        failedPaymentsCount: 0,
        openTicketsCount: 0,
      });
      expect(healthy.status).toBe('HEALTHY');
      expect(healthy.score).toBe(100);
      expect(healthy.onboarding.percent).toBe(100);

      const paymentIssue = computeMerchantHealth({
        store: {
          id: 'st_2',
          name: 'Alex Store',
          status: StoreStatus.PAST_DUE,
        },
        productsCount: 0,
        ordersCount: 0,
        posCount: 0,
        failedPaymentsCount: 2,
        openTicketsCount: 3,
      });
      expect(paymentIssue.status).toBe('PAYMENT_ISSUE');
      expect(paymentIssue.score).toBeLessThan(50);
    });

    it('requires a documented reason when suspending a merchant store', async () => {
      const mockFirestore = {
        getById: jest.fn().mockResolvedValue({
          id: 'st_1',
          name: 'Test Store',
          status: StoreStatus.ACTIVE,
          deletedAt: null,
        }),
      };
      const service = new AdminMerchantsService(
        mockFirestore as never,
        { isConfigured: false } as never,
        { delByPrefix: jest.fn() } as never,
        { sendStoreStatusEmail: jest.fn() } as never,
        { recordAudit: jest.fn() } as never,
      );

      await expect(
        service.updateStoreStatus(superAdmin, 'st_1', {
          status: StoreStatus.SUSPENDED,
          reason: '',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('AdminFinanceService reconciliation & dual-control refunds', () => {
    it('detects missing Kashier webhooks, duplicate references, and amount mismatches', async () => {
      const mockFirestore = {
        query: jest.fn().mockImplementation((col: string) => {
          if (col === 'Payment') {
            return Promise.resolve([
              {
                id: 'pay_1',
                storeId: 'st_1',
                provider: 'KASHIER',
                amount: 1000,
                currency: 'EGP',
                status: PaymentStatus.CAPTURED,
                gatewayTransactionId: 'TX-DUP',
              },
              {
                id: 'pay_2',
                storeId: 'st_1',
                provider: 'KASHIER',
                amount: 500,
                currency: 'EGP',
                status: PaymentStatus.CAPTURED,
                gatewayTransactionId: 'TX-DUP',
              },
            ]);
          }
          return Promise.resolve([
            {
              id: 'wh_1',
              paymentId: 'pay_1',
              amount: 900,
            },
          ]);
        }),
      };

      const finance = new AdminFinanceService(
        mockFirestore as never,
        {} as never,
        { recordAudit: jest.fn() } as never,
      );

      const report = await finance.getReconciliationReport();
      const types = report.discrepancies.map((d) => d.issueType);
      expect(types).toContain('DUPLICATE_GATEWAY_REFERENCE');
      expect(types).toContain('AMOUNT_MISMATCH');
      expect(types).toContain('MISSING_GATEWAY_WEBHOOK');
    });

    it('queues refunds above threshold into AdminApproval instead of executing immediately', async () => {
      const mockFirestore = {
        getById: jest.fn().mockImplementation((col: string) => {
          if (col === 'PlatformSetting') {
            return Promise.resolve({ refundApprovalThresholdEgp: 5000 });
          }
          return Promise.resolve({
            id: 'pay_big',
            storeId: 'st_1',
            amount: 8500,
            currency: 'EGP',
            status: PaymentStatus.CAPTURED,
          });
        }),
        create: jest.fn().mockResolvedValue({ id: 'apr_1', status: 'PENDING' }),
      };
      const mockPayments = { refundPayment: jest.fn() };
      const mockAudit = { recordAudit: jest.fn().mockResolvedValue({ id: 'aud_1' }) };

      const finance = new AdminFinanceService(
        mockFirestore as never,
        mockPayments as never,
        mockAudit as never,
      );

      const res = await finance.initiateRefund(financeAdmin, 'pay_big', {
        reason: 'Customer return dispute settled',
      });

      expect(res.requiresApproval).toBe(true);
      expect(mockPayments.refundPayment).not.toHaveBeenCalled();
      expect(mockFirestore.create).toHaveBeenCalledWith(
        'AdminApproval',
        expect.objectContaining({ actionType: 'PAYMENT_REFUND', amount: 8500 }),
      );
    });
  });

  describe('AdminOperationsService dual-control approvals', () => {
    it('blocks non-SUPER_ADMIN requester from approving their own approval request', async () => {
      const mockFirestore = {
        getById: jest.fn().mockResolvedValue({
          id: 'apr_1',
          actionType: 'PAYMENT_REFUND',
          status: 'PENDING',
          requestedBy: financeAdmin.id,
        }),
      };

      const ops = new AdminOperationsService(
        mockFirestore as never,
        { isConfigured: false } as never,
        { getStatus: () => 'memory' } as never,
        { getStatus: () => 'unconfigured' } as never,
        { get: () => undefined } as never,
        { refundPayment: jest.fn() } as never,
        { recordAudit: jest.fn() } as never,
      );

      await expect(
        ops.reviewApproval(financeAdmin, 'apr_1', {
          decision: 'APPROVED',
          reviewNote: 'Self-approving',
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });
});
