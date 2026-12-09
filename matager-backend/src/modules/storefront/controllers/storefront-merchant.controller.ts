import { Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StoreRoles } from '../../../common/decorators/auth.decorators';
import { UserRole } from '../../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../../common/guards/store-access.guard';
import { StorefrontEngagementService } from '../services/storefront-engagement.service';
import {
  AnswerProductQuestionDto,
  ModerateReviewDto,
  UpdateReturnRequestStatusDto,
} from '../dto/storefront.dto';

@ApiTags('Storefront Merchant Management')
@ApiBearerAuth()
@UseGuards(StoreAccessGuard)
@Controller('stores/:storeId')
export class StorefrontMerchantController {
  constructor(private readonly engagement: StorefrontEngagementService) {}

  @Get('reviews')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.SUPPORT)
  @ApiOperation({ summary: 'List store product reviews for moderation' })
  listReviews(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.engagement.listStoreReviewsForMerchant(req.resolvedStore.id);
  }

  @Patch('reviews/:reviewId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.SUPPORT)
  @ApiOperation({ summary: 'Approve/reject a product review or reply as merchant' })
  moderateReview(
    @Param('storeId') _storeId: string,
    @Param('reviewId') reviewId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: ModerateReviewDto,
  ) {
    return this.engagement.moderateReview(req.resolvedStore.id, reviewId, dto);
  }

  @Patch('questions/:questionId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.SUPPORT)
  @ApiOperation({ summary: 'Answer a customer product question' })
  answerQuestion(
    @Param('storeId') _storeId: string,
    @Param('questionId') questionId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: AnswerProductQuestionDto,
  ) {
    return this.engagement.answerQuestion(req.resolvedStore.id, questionId, dto);
  }

  @Get('returns')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.SUPPORT)
  @ApiOperation({ summary: 'List customer storefront return requests' })
  listReturns(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.engagement.listStoreReturnsForMerchant(req.resolvedStore.id);
  }

  @Patch('returns/:returnId')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Approve, reject, or mark refunded a customer return request' })
  updateReturnStatus(
    @Param('storeId') _storeId: string,
    @Param('returnId') returnId: string,
    @Req() req: { resolvedStore: { id: string } },
    @Body() dto: UpdateReturnRequestStatusDto,
  ) {
    return this.engagement.updateReturnRequestStatus(req.resolvedStore.id, returnId, dto);
  }

  @Get('storefront-analytics')
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @ApiOperation({ summary: 'Get tenant-scoped storefront visits, searches, and funnel metrics' })
  getAnalytics(@Param('storeId') _storeId: string, @Req() req: { resolvedStore: { id: string } }) {
    return this.engagement.getStorefrontAnalyticsSummary(req.resolvedStore.id);
  }
}
