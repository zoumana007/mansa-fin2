import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import type {
  CreateMerchantOrderReturnDto,
  DecideMerchantOrderReturnDto,
  ReceiveMerchantOrderReturnDto,
} from "./dto/order-return.dto.js";
import { MerchantOrderReturnService } from "./merchant-order-return.service.js";
import { MERCHANT_PERMISSIONS } from "./permissions.js";

@Controller("v1/merchant/returns")
export class MerchantOrderReturnController {
  constructor(private readonly returns: MerchantOrderReturnService) {}

  @Get()
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead)
  list(@Req() request: AuthenticatedRequest) {
    return this.returns.list(request.authentication.userId);
  }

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

  @Post(":id/decisions")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage)
  decide(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: DecideMerchantOrderReturnDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.returns.decide(id, input, key, request.authentication.userId);
  }

  @Post(":id/receipts")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage)
  receive(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: ReceiveMerchantOrderReturnDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.returns.receive(id, input, key, request.authentication.userId);
  }
}
