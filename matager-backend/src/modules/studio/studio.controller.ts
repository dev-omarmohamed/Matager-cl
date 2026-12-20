import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  AuthenticatedUser,
  CurrentUser,
  Public,
  StoreRoles,
} from '../../common/decorators/auth.decorators';
import { UserRole } from '../../common/enums/domain.enums';
import { StoreAccessGuard } from '../../common/guards/store-access.guard';
import { StudioService } from './studio.service';
import {
  BulkStudioRecordsDto,
  CreateStudioPageDto,
  CreateStudioRecordDto,
  CreateStudioSchemaDto,
  CreateStudioTemplateDto,
  CreateStudioWorkflowDto,
  DuplicateStudioPageDto,
  ExecuteStudioWorkflowDto,
  ImportStudioRecordsDto,
  PublishStudioPageDto,
  SchemaImpactCheckDto,
  UpdateStudioPageDto,
  UpdateStudioPosConfigDto,
  UpdateStudioRecordDto,
  UpdateStudioSchemaDto,
  UpdateStudioWorkflowDto,
} from './dto/studio.dto';

@ApiTags('Matager Studio')
@Controller()
export class StudioController {
  constructor(private readonly studioService: StudioService) {}

  // ── Public Published Page Runtime Endpoint ────────────────────────────────
  @Public()
  @Throttle({ default: { ttl: 60000, limit: 90 } })
  @Get('studio/public/:storeKey/pages/:slug')
  @ApiOperation({ summary: 'Get a published Matager Studio page with real live catalog and public bound collections' })
  getPublicPublishedPage(
    @Param('storeKey') storeKey: string,
    @Param('slug') slug: string,
  ) {
    return this.studioService.getPublicPublishedPage(storeKey, slug);
  }

  // ── Store-Scoped Authenticated Studio Endpoints ───────────────────────────

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/studio/overview')
  @ApiOperation({ summary: 'Bootstrap Matager Studio workspace with live products, categories, media, and templates' })
  getOverview(@Req() req: any, @CurrentUser() user: AuthenticatedUser) {
    return this.studioService.getStudioOverview(req.resolvedStore.id, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/studio/media')
  @ApiOperation({ summary: 'List store-owned uploaded media assets for Studio pickers' })
  listMedia(@Req() req: any) {
    return this.studioService.listMediaAssets(req.resolvedStore.id);
  }

  // ── Pillar 1: Visual UI Builder Pages & Reusable Templates ────────────────

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/studio/pages')
  @ApiOperation({ summary: 'List all Studio pages for a store' })
  listPages(@Req() req: any) {
    return this.studioService.listPages(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/pages')
  @ApiOperation({ summary: 'Create a new Studio page' })
  createPage(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudioPageDto,
  ) {
    return this.studioService.createPage(req.resolvedStore.id, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/pages/:pageId/duplicate')
  @ApiOperation({ summary: 'Duplicate an existing Studio page under a new slug' })
  duplicatePage(
    @Req() req: any,
    @Param('pageId') pageId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DuplicateStudioPageDto,
  ) {
    return this.studioService.duplicatePage(req.resolvedStore.id, pageId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Put('stores/:storeId/studio/pages/:pageId')
  @ApiOperation({ summary: 'Save draft blocks, theme tokens, SEO, or metadata of a Studio page' })
  updatePage(
    @Req() req: any,
    @Param('pageId') pageId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStudioPageDto,
  ) {
    return this.studioService.updatePage(req.resolvedStore.id, pageId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/pages/:pageId/publish')
  @ApiOperation({ summary: 'Publish a Studio page live and snapshot an immutable revision' })
  publishPage(
    @Req() req: any,
    @Param('pageId') pageId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PublishStudioPageDto,
  ) {
    return this.studioService.publishPage(req.resolvedStore.id, pageId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/studio/pages/:pageId/revisions')
  @ApiOperation({ summary: 'List immutable publish revisions for a Studio page' })
  listRevisions(@Req() req: any, @Param('pageId') pageId: string) {
    return this.studioService.listRevisions(req.resolvedStore.id, pageId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/pages/:pageId/revisions/:revisionId/rollback')
  @ApiOperation({ summary: 'Restore draft blocks and theme tokens from a previous revision' })
  rollbackRevision(
    @Req() req: any,
    @Param('pageId') pageId: string,
    @Param('revisionId') revisionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.studioService.rollbackRevision(req.resolvedStore.id, pageId, revisionId, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER)
  @Delete('stores/:storeId/studio/pages/:pageId')
  @ApiOperation({ summary: 'Delete a custom Studio page (home page protected)' })
  deletePage(@Req() req: any, @Param('pageId') pageId: string) {
    return this.studioService.deletePage(req.resolvedStore.id, pageId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/studio/templates')
  @ApiOperation({ summary: 'List saved reusable section and page templates' })
  listTemplates(@Req() req: any) {
    return this.studioService.listTemplates(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/templates')
  @ApiOperation({ summary: 'Save a reusable section or page template' })
  createTemplate(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudioTemplateDto,
  ) {
    return this.studioService.createTemplate(req.resolvedStore.id, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Delete('stores/:storeId/studio/templates/:templateId')
  @ApiOperation({ summary: 'Delete a saved reusable template' })
  deleteTemplate(@Req() req: any, @Param('templateId') templateId: string) {
    return this.studioService.deleteTemplate(req.resolvedStore.id, templateId);
  }

  // ── Pillar 2: POS Operations Studio ───────────────────────────────────────

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.CASHIER)
  @Get('stores/:storeId/studio/pos-config')
  @ApiOperation({ summary: 'Get Studio POS layout, rules, and receipt template configuration' })
  getPosConfig(@Req() req: any) {
    return this.studioService.getPosConfig(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Put('stores/:storeId/studio/pos-config')
  @ApiOperation({ summary: 'Update Studio POS layout, checkout rules, quick tiles, and receipt template' })
  updatePosConfig(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStudioPosConfigDto,
  ) {
    return this.studioService.updatePosConfig(req.resolvedStore.id, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER)
  @Post('stores/:storeId/studio/pos-config/reset')
  @ApiOperation({ summary: 'Reset Studio POS configuration to defaults' })
  resetPosConfig(@Req() req: any, @CurrentUser() user: AuthenticatedUser) {
    return this.studioService.resetPosConfig(req.resolvedStore.id, user);
  }

  // ── Pillar 3: Data Builder & Data Management ──────────────────────────────

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @Get('stores/:storeId/studio/schemas')
  @ApiOperation({ summary: 'List custom data schemas defined in Matager Studio' })
  listSchemas(@Req() req: any) {
    return this.studioService.listSchemas(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/schemas')
  @ApiOperation({ summary: 'Create a custom data schema (metaobject / content type)' })
  createSchema(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudioSchemaDto,
  ) {
    return this.studioService.createSchema(req.resolvedStore.id, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/schemas/:schemaId/impact')
  @ApiOperation({ summary: 'Analyze data impact before applying schema field changes' })
  analyzeSchemaImpact(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @Body() dto: SchemaImpactCheckDto,
  ) {
    return this.studioService.analyzeSchemaImpact(req.resolvedStore.id, schemaId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Put('stores/:storeId/studio/schemas/:schemaId')
  @ApiOperation({ summary: 'Update a custom data schema definition' })
  updateSchema(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStudioSchemaDto,
  ) {
    return this.studioService.updateSchema(req.resolvedStore.id, schemaId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER)
  @Delete('stores/:storeId/studio/schemas/:schemaId')
  @ApiOperation({ summary: 'Delete a custom data schema and its records' })
  deleteSchema(@Req() req: any, @Param('schemaId') schemaId: string) {
    return this.studioService.deleteSchema(req.resolvedStore.id, schemaId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER, UserRole.STOCK_KEEPER)
  @Get('stores/:storeId/studio/schemas/:schemaId/records')
  @ApiOperation({ summary: 'List records for a custom data schema with search, status, sorting, and pagination' })
  listRecords(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: 'asc' | 'desc',
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.studioService.listRecords(
      req.resolvedStore.id,
      schemaId,
      search,
      status,
      sortBy,
      sortDir,
      page ? Number(page) : 1,
      pageSize ? Number(pageSize) : 50,
    );
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/schemas/:schemaId/records')
  @ApiOperation({ summary: 'Create a schema-validated record' })
  createRecord(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudioRecordDto,
  ) {
    return this.studioService.createRecord(req.resolvedStore.id, schemaId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/schemas/:schemaId/records/bulk')
  @ApiOperation({ summary: 'Bulk delete or update status of custom schema records' })
  bulkRecords(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: BulkStudioRecordsDto,
  ) {
    return this.studioService.bulkRecords(req.resolvedStore.id, schemaId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/schemas/:schemaId/records/import')
  @ApiOperation({ summary: 'Validate (dryRun) or import tabular/CSV records with full error reporting' })
  importRecords(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ImportStudioRecordsDto,
  ) {
    return this.studioService.importRecords(req.resolvedStore.id, schemaId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Patch('stores/:storeId/studio/schemas/:schemaId/records/:recordId')
  @ApiOperation({ summary: 'Update a schema-validated record' })
  updateRecord(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @Param('recordId') recordId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStudioRecordDto,
  ) {
    return this.studioService.updateRecord(req.resolvedStore.id, schemaId, recordId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Delete('stores/:storeId/studio/schemas/:schemaId/records/:recordId')
  @ApiOperation({ summary: 'Delete a custom schema record' })
  deleteRecord(
    @Req() req: any,
    @Param('schemaId') schemaId: string,
    @Param('recordId') recordId: string,
  ) {
    return this.studioService.deleteRecord(req.resolvedStore.id, schemaId, recordId);
  }

  // ── Pillar 4: Visual Data Workflows & Automation Engine ───────────────────

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/studio/workflows')
  @ApiOperation({ summary: 'List automation workflows for a store' })
  listWorkflows(@Req() req: any) {
    return this.studioService.listWorkflows(req.resolvedStore.id);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/workflows')
  @ApiOperation({ summary: 'Create an automation workflow' })
  createWorkflow(
    @Req() req: any,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateStudioWorkflowDto,
  ) {
    return this.studioService.createWorkflow(req.resolvedStore.id, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Put('stores/:storeId/studio/workflows/:workflowId')
  @ApiOperation({ summary: 'Update an automation workflow' })
  updateWorkflow(
    @Req() req: any,
    @Param('workflowId') workflowId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateStudioWorkflowDto,
  ) {
    return this.studioService.updateWorkflow(req.resolvedStore.id, workflowId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER)
  @Delete('stores/:storeId/studio/workflows/:workflowId')
  @ApiOperation({ summary: 'Delete an automation workflow' })
  deleteWorkflow(@Req() req: any, @Param('workflowId') workflowId: string) {
    return this.studioService.deleteWorkflow(req.resolvedStore.id, workflowId);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Post('stores/:storeId/studio/workflows/:workflowId/execute')
  @ApiOperation({ summary: 'Run or dry-run simulate an automation workflow with a payload' })
  executeWorkflow(
    @Req() req: any,
    @Param('workflowId') workflowId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ExecuteStudioWorkflowDto,
  ) {
    return this.studioService.executeWorkflow(req.resolvedStore.id, workflowId, dto, user);
  }

  @ApiBearerAuth()
  @UseGuards(StoreAccessGuard)
  @StoreRoles(UserRole.STORE_OWNER, UserRole.MANAGER)
  @Get('stores/:storeId/studio/workflow-runs')
  @ApiOperation({ summary: 'List workflow execution & simulation logs' })
  listWorkflowRuns(
    @Req() req: any,
    @Query('workflowId') workflowId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.studioService.listWorkflowRuns(
      req.resolvedStore.id,
      workflowId,
      limit ? Number(limit) : 30,
    );
  }
}
