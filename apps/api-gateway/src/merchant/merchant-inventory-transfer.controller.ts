import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import type {
  CreateInventoryTransferDto,
  ReceiveInventoryTransferDto,
  TransitionInventoryTransferDto,
} from "./dto/inventory.dto.js";
import { MerchantInventoryTransferService } from "./merchant-inventory-transfer.service.js";
import { MERCHANT_PERMISSIONS } from "./permissions.js";

@Controller("v1/merchant/inventory/transfers")
export class MerchantInventoryTransferController {
  constructor(private readonly transfers: MerchantInventoryTransferService) {}
  @Get()
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead)
  list(@Req() request: AuthenticatedRequest) {
    return this.transfers.list(request.authentication.userId);
  }
  @Post()
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  create(
    @Body() input: CreateInventoryTransferDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.create(input, key, request.authentication.userId);
  }
  @Post(":id/request")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  request(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: TransitionInventoryTransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.request(id, input, request.authentication.userId);
  }
  @Post(":id/approve")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  approve(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: TransitionInventoryTransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.approve(id, input, request.authentication.userId);
  }
  @Post(":id/dispatch")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  dispatch(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: TransitionInventoryTransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.dispatch(id, input, request.authentication.userId);
  }
  @Post(":id/receive")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  receive(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: ReceiveInventoryTransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.receive(id, input, request.authentication.userId);
  }
  @Post(":id/cancel")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  cancel(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: TransitionInventoryTransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.cancel(id, input, request.authentication.userId);
  }
}
