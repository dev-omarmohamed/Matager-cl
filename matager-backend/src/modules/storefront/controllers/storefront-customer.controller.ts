import { Body, Controller, Delete, Get, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser, CurrentUser } from '../../../common/decorators/auth.decorators';
import { StorefrontCustomerService } from '../services/storefront-customer.service';
import {
  CustomerAddressDto,
  SyncCartDto,
  SyncWishlistDto,
  UpdateCustomerProfileDto,
} from '../dto/storefront.dto';

@ApiTags('Storefront Customer Account')
@ApiBearerAuth()
@Controller('storefront/:storeKey/me')
export class StorefrontCustomerController {
  constructor(private readonly customer: StorefrontCustomerService) {}

  @Get('profile')
  @ApiOperation({ summary: 'Get authenticated customer profile' })
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.customer.getProfile(user.id);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Update authenticated customer profile' })
  updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateCustomerProfileDto,
  ) {
    return this.customer.updateProfile(user.id, dto);
  }

  @Get('addresses')
  @ApiOperation({ summary: 'List saved Egyptian delivery addresses for this store' })
  listAddresses(@Param('storeKey') storeKey: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customer.listAddresses(storeKey, user.id);
  }

  @Post('addresses')
  @ApiOperation({ summary: 'Add a saved delivery address' })
  createAddress(
    @Param('storeKey') storeKey: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CustomerAddressDto,
  ) {
    return this.customer.createAddress(storeKey, user.id, dto);
  }

  @Patch('addresses/:addressId')
  @ApiOperation({ summary: 'Update a saved delivery address' })
  updateAddress(
    @Param('storeKey') storeKey: string,
    @Param('addressId') addressId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: Partial<CustomerAddressDto>,
  ) {
    return this.customer.updateAddress(storeKey, user.id, addressId, dto);
  }

  @Delete('addresses/:addressId')
  @ApiOperation({ summary: 'Delete a saved delivery address' })
  deleteAddress(
    @Param('storeKey') storeKey: string,
    @Param('addressId') addressId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customer.deleteAddress(storeKey, user.id, addressId);
  }

  @Get('cart')
  @ApiOperation({ summary: 'Get server-persisted customer cart with live price & stock revalidation' })
  getCart(@Param('storeKey') storeKey: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customer.getCart(storeKey, user.id);
  }

  @Put('cart')
  @ApiOperation({ summary: 'Replace server-persisted customer cart' })
  replaceCart(
    @Param('storeKey') storeKey: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SyncCartDto,
  ) {
    return this.customer.replaceCart(storeKey, user.id, dto.items);
  }

  @Post('cart/merge')
  @ApiOperation({ summary: 'Merge guest cart into customer cart and return price/stock adjustment notices' })
  mergeCart(
    @Param('storeKey') storeKey: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SyncCartDto,
  ) {
    return this.customer.mergeGuestCart(storeKey, user.id, dto.items);
  }

  @Get('wishlist')
  @ApiOperation({ summary: 'Get customer saved wishlist for this store' })
  getWishlist(@Param('storeKey') storeKey: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customer.getWishlist(storeKey, user.id);
  }

  @Post('wishlist/:productId')
  @ApiOperation({ summary: 'Add product to customer wishlist' })
  addToWishlist(
    @Param('storeKey') storeKey: string,
    @Param('productId') productId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customer.addToWishlist(storeKey, user.id, productId);
  }

  @Delete('wishlist/:productId')
  @ApiOperation({ summary: 'Remove product from customer wishlist' })
  removeFromWishlist(
    @Param('storeKey') storeKey: string,
    @Param('productId') productId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.customer.removeFromWishlist(storeKey, user.id, productId);
  }

  @Post('wishlist/sync')
  @ApiOperation({ summary: 'Sync guest wishlist IDs into authenticated wishlist without duplicates' })
  syncWishlist(
    @Param('storeKey') storeKey: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SyncWishlistDto,
  ) {
    return this.customer.syncWishlist(storeKey, user.id, dto.productIds);
  }

  @Get('orders')
  @ApiOperation({ summary: 'List authenticated customer orders scoped to this store' })
  listOrders(@Param('storeKey') storeKey: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customer.listCustomerOrders(storeKey, user.id, user.email);
  }

  @Get('returns')
  @ApiOperation({ summary: 'List authenticated customer return requests scoped to this store' })
  listReturns(@Param('storeKey') storeKey: string, @CurrentUser() user: AuthenticatedUser) {
    return this.customer.listCustomerReturns(storeKey, user.id);
  }
}
