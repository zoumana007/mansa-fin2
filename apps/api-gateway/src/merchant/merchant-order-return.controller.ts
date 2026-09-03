import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import type { CreateMerchantOrderReturnDto } from "./dto/order-return.dto.js";
import { MerchantOrderReturnService } from "./merchant-order-return.service.js";
import { MERCHANT_PERMISSIONS } from "./permissions.js";

@Controller("v1/merchant/returns")
export class MerchantOrderReturnController {
  constructor(private readonly returns: MerchantOrderReturnService) {}

  @Post()
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage)
  create(
    @Body() input: CreateMerchantOrderReturnDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.returns.create(input, key, request.authentication.userId);
  }

  @Get(":id")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead)
  get(@Param("id", new ParseUUIDPipe()) id: string, @Req() request: AuthenticatedRequest) {
    return this.returns.get(id, request.authentication.userId);
  }
}
