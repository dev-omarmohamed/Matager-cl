import {
  applyCashRounding,
  calculateTaxBreakdown,
  multiplyMoney,
  normalizeTaxRate,
  subtractMoney,
  sumMoney,
} from './utils/money.util';
import { isValidEgyptianOrIntlPhone, normalizePhoneNumber } from './utils/phone.util';
import { assertBranchScope, assertTerminalScope, PosActorContext } from './utils/pos-permissions.util';
import { UserRole } from '../../common/enums/domain.enums';
import { ForbiddenException } from '@nestjs/common';

describe('POS Utilities (Money, VAT, Egyptian Phone, Permissions)', () => {
  describe('money.util', () => {
    it('eliminates IEEE-754 floating-point drift on piastre arithmetic', () => {
      expect(sumMoney([0.1, 0.2])).toBe(0.3);
      expect(subtractMoney(100, 33.33)).toBe(66.67);
      expect(multiplyMoney(19.99, 3)).toBe(59.97);
    });

    it('normalizes both percentage (14) and decimal (0.14) tax rates', () => {
      expect(normalizeTaxRate(14, 'EGP')).toBe(0.14);
      expect(normalizeTaxRate(0.14, 'EGP')).toBe(0.14);
      expect(normalizeTaxRate(undefined, 'EGP')).toBe(0.14);
      expect(normalizeTaxRate(undefined, 'SAR')).toBe(0.15);
      expect(normalizeTaxRate(undefined, 'AED')).toBe(0.05);
      expect(normalizeTaxRate(undefined, 'KWD')).toBe(0);
    });

    it('computes 14% EGP VAT accurately for both exclusive and inclusive pricing', () => {
      const excl = calculateTaxBreakdown(1000, 0.14, false);
      expect(excl).toEqual({ netAmount: 1000, taxAmount: 140, grossAmount: 1140 });

      const incl = calculateTaxBreakdown(1140, 0.14, true);
      expect(incl).toEqual({ netAmount: 1000, taxAmount: 140, grossAmount: 1140 });
    });

    it('applies configurable cash rounding rules', () => {
      expect(applyCashRounding(100.13, 'NEAREST_0_25')).toEqual({
        roundedTotal: 100.25,
        roundingAdjustment: 0.12,
      });
      expect(applyCashRounding(100.6, 'NEAREST_1_00')).toEqual({
        roundedTotal: 101,
        roundingAdjustment: 0.4,
      });
    });
  });

  describe('phone.util (Egyptian & International)', () => {
    it('normalizes Egyptian mobile numbers including Arabic numerals', () => {
      expect(normalizePhoneNumber('01012345678')).toBe('+201012345678');
      expect(normalizePhoneNumber('+20 111 234 5678')).toBe('+201112345678');
      expect(normalizePhoneNumber('00201212345678')).toBe('+201212345678');
      expect(normalizePhoneNumber('٠١٥١٢٣٤٥٦٧٨')).toBe('+201512345678');
      expect(isValidEgyptianOrIntlPhone('01012345678')).toBe(true);
      expect(isValidEgyptianOrIntlPhone('+966501234567')).toBe(true);
      expect(isValidEgyptianOrIntlPhone('123')).toBe(false);
    });
  });

  describe('pos-permissions.util', () => {
    const cashierActor: PosActorContext = {
      user: { id: 'emp:1', email: 'c@store.eg', name: 'Cashier Ali', role: UserRole.CASHIER, employeeId: 'emp1', scopedStoreId: 's1' },
      storeId: 's1',
      membership: { id: 'emp1', role: 'CASHIER', posNodeScope: 'dedicated', posNodeId: 'TERM-01', branchId: 'br-1' },
      effectiveRole: UserRole.CASHIER,
      actorId: 'emp1',
      actorName: 'Cashier Ali',
      isOwnerOrAdmin: false,
      isManagerOrAbove: false,
    };

    it('enforces dedicated terminal scope for cashiers', () => {
      expect(() => assertTerminalScope(cashierActor, { id: 't1', legacyId: 'TERM-01' })).not.toThrow();
      expect(() => assertTerminalScope(cashierActor, { id: 't2', legacyId: 'TERM-02' })).toThrow(ForbiddenException);
    });

    it('enforces branch scope for cashiers', () => {
      expect(() => assertBranchScope(cashierActor, 'br-1')).not.toThrow();
      expect(() => assertBranchScope(cashierActor, 'br-2')).toThrow(ForbiddenException);
    });
  });
});
