import { ForbiddenException } from '@nestjs/common';
import { WholesalersService } from './wholesalers.service';
import { UserRole } from '../../common/enums/domain.enums';

describe('WholesalersService (IDOR Protection)', () => {
  it('blocks creating a B2B inquiry on behalf of an unowned store', async () => {
    const mockFirestore: any = {
      getById: jest.fn(async (col: string, id: string) => {
        if (col === 'Store' && id === 'store_victim') {
          return { id: 'store_victim', ownerId: 'owner_victim', deletedAt: null };
        }
        return null;
      }),
      findOne: jest.fn(async () => null),
      query: jest.fn(async () => []),
    };
    const service = new WholesalersService(mockFirestore);

    await expect(
      service.createInquiry(
        { id: 'attacker_uid', email: 'x@test.com', name: 'Attacker', role: UserRole.STORE_OWNER },
        { storeId: 'store_victim', wholesalerId: 'wh_1', sku: 'SKU-1', qty: 10 },
      ),
    ).rejects.toThrow(ForbiddenException);
  });
});
