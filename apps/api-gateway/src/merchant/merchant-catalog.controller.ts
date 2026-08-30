import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { CreateCatalogItemDto, UpdateCatalogItemDto } from "./dto/catalog.dto.js";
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
}
