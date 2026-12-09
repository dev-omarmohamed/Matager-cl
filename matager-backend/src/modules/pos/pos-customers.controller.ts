import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StoreRoles } from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import {
  CreatePosCustomerDto,
  RecordCreditRepaymentDto,
  UpdatePosCustomerDto,
} from './dto/pos-customer.dto';
import { PosCustomerService } from './services/pos-customer.service';
import { resolvePosActor } from './utils/pos-permissions.util';

@ApiTags('POS Customers, Loyalty & Credit')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId/pos/customers')
export class PosCustomersController {
  constructor(private readonly customers: PosCustomerService) {}

  @Get()
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'Search store POS CRM customers by name, Egyptian phone, or code' })
  search(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Query('q') q?: string,
  ) {
    return this.customers.searchCustomers(req.resolvedStore.id, q);
  }

  @Get(':customerId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'Get customer profile, purchase history, loyalty & credit ledger' })
  detail(
    @Param('storeId') _storeId: string,
    @Param('customerId') customerId: string,
    @Req() req: any,
  ) {
    return this.customers.getCustomerDetail(req.resolvedStore.id, customerId);
  }

  @Post()
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Quick-register a new POS customer with Egyptian phone normalization' })
  create(
    @Param('storeId') _storeId: string,
    @Req() req: any,
    @Body() dto: CreatePosCustomerDto,
  ) {
    return this.customers.createCustomer(req.resolvedStore.id, dto, resolvePosActor(req));
  }

  @Patch(':customerId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @ApiOperation({ summary: 'Update POS customer information' })
  update(
    @Param('storeId') _storeId: string,
    @Param('customerId') customerId: string,
    @Req() req: any,
    @Body() dto: UpdatePosCustomerDto,
  ) {
    return this.customers.updateCustomer(
      req.resolvedStore.id,
      customerId,
      dto,
      resolvePosActor(req),
    );
  }

  @Post(':customerId/repayments')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER, UserRole.FINANCE)
  @ApiOperation({ summary: 'Record a partial or full deferred credit repayment' })
  recordRepayment(
    @Param('storeId') _storeId: string,
    @Param('customerId') customerId: string,
    @Req() req: any,
    @Body() dto: RecordCreditRepaymentDto,
  ) {
    return this.customers.recordCreditRepayment(
      req.resolvedStore.id,
      customerId,
      dto,
      resolvePosActor(req),
    );
  }
}
