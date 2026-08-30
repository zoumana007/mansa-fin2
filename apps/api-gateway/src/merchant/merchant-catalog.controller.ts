import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  ArchiveCatalogCategoryDto,
  CreateCatalogCategoryDto,
  CreateCatalogItemDto,
  CreateCatalogOptionDto,
  CreateCatalogVariantDto,
  UpdateCatalogItemDto,
  UpdateCatalogOptionDto,
  UpdateCatalogVariantDto,
} from "./dto/catalog.dto.js";
import { MerchantCatalogService } from "./merchant-catalog.service.js";
import { MERCHANT_PERMISSIONS } from "./permissions.js";

@Controller("v1/merchant/catalog")
export class MerchantCatalogController {
  constructor(private readonly catalog: MerchantCatalogService) {}

  @Get("products")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead)
  list(@Req() request: AuthenticatedRequest) {
    return this.catalog.list(request.authentication.userId);
  }

  @Get("categories")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead)
  listCategories(@Req() request: AuthenticatedRequest) {
    return this.catalog.listCategories(request.authentication.userId);
  }

  @Post("categories")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate)
  createCategory(@Body() input: CreateCatalogCategoryDto, @Req() request: AuthenticatedRequest) {
    return this.catalog.createCategory(input, request.authentication.userId);
  }

  @Patch("categories/:categoryId/archive")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate)
  archiveCategory(
    @Param("categoryId", new ParseUUIDPipe()) categoryId: string,
    @Body() input: ArchiveCatalogCategoryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.archiveCategory(categoryId, input, request.authentication.userId);
  }

  @Post("products")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate)
  create(@Body() input: CreateCatalogItemDto, @Req() request: AuthenticatedRequest) {
    return this.catalog.create(input, request.authentication.userId);
  }

  @Patch("products/:itemId")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate)
  update(
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Body() input: UpdateCatalogItemDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.update(itemId, input, request.authentication.userId);
  }

  @Get("products/:itemId/variants")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead)
  listVariants(
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.listVariants(itemId, request.authentication.userId);
  }

  @Post("products/:itemId/variants")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate)
  createVariant(
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Body() input: CreateCatalogVariantDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.createVariant(itemId, input, request.authentication.userId);
  }

  @Patch("variants/:variantId")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate)
  updateVariant(
    @Param("variantId", new ParseUUIDPipe()) variantId: string,
    @Body() input: UpdateCatalogVariantDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.updateVariant(variantId, input, request.authentication.userId);
  }

  @Get("products/:itemId/options")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogRead)
  listOptions(
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.listOptions(itemId, request.authentication.userId);
  }

  @Post("products/:itemId/options")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogCreate)
  createOption(
    @Param("itemId", new ParseUUIDPipe()) itemId: string,
    @Body() input: CreateCatalogOptionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.createOption(itemId, input, request.authentication.userId);
  }

  @Patch("options/:optionId")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.catalogUpdate)
  updateOption(
    @Param("optionId", new ParseUUIDPipe()) optionId: string,
    @Body() input: UpdateCatalogOptionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.catalog.updateOption(optionId, input, request.authentication.userId);
  }
}
