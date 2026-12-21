import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { ExpireOrderStockReservationsDto } from "./dto/order.dto.js";
import type {
  ConsumeOrderStockReservationDto,
  CreateOrderFulfillmentProofDto,
  CreateMerchantOrderDto,
  CreateOrderStockReservationDto,
  ReleaseOrderStockReservationDto,
  TransitionMerchantOrderLineDto,
  TransitionMerchantOrderDto,
} from "./dto/order.dto.js";
import { MerchantOrderService } from "./merchant-order.service.js";
import { MerchantOrderStockService } from "./merchant-order-stock.service.js";
import { MERCHANT_PERMISSIONS } from "./permissions.js";

@Controller("v1/merchant/orders")
export class MerchantOrderController {
  constructor(
    private readonly orders: MerchantOrderService,
    private readonly stock: MerchantOrderStockService,
  ) {}

  @Get()
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead)
  list(@Req() request: AuthenticatedRequest) {
    return this.orders.list(request.authentication.userId);
  }

  @Get(":id")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderRead)
  get(@Param("id", new ParseUUIDPipe()) id: string, @Req() request: AuthenticatedRequest) {
    return this.orders.get(id, request.authentication.userId);
  }

  @Post()
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderCreate)
  create(
    @Body() input: CreateMerchantOrderDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.orders.create(input, key, request.authentication.userId);
  }

  @Post("stock-reservations/expire-due")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  expireDueStock(
    @Body() input: ExpireOrderStockReservationsDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.stock.expireDue(input, key, request.authentication.userId);
  }

  @Post(":id/transitions")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage)
  transition(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: TransitionMerchantOrderDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.orders.transition(id, input, key, request.authentication.userId);
  }

  @Post(":id/lines/:lineId/preparation-transitions")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage)
  transitionLine(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("lineId", new ParseUUIDPipe()) lineId: string,
    @Body() input: TransitionMerchantOrderLineDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.orders.transitionLine(id, lineId, input, key, request.authentication.userId);
  }

  @Post(":id/fulfillment-proofs")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.orderManage)
  createFulfillmentProof(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: CreateOrderFulfillmentProofDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.orders.createFulfillmentProof(id, input, key, request.authentication.userId);
  }

  @Post(":id/stock-reservation")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  reserveStock(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: CreateOrderStockReservationDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.stock.reserve(id, input, key, request.authentication.userId);
  }

  @Post(":id/stock-reservation/release")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  releaseStock(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: ReleaseOrderStockReservationDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.stock.release(id, input, key, request.authentication.userId);
  }

  @Post(":id/stock-reservation/consume")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  consumeStock(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: ConsumeOrderStockReservationDto,
    @Headers("idempotency-key") key: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.stock.consume(id, input, key, request.authentication.userId);
  }
}
