import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  CreateInventoryLocationDto,
  CreateInventoryCountDto,
  CreateInventoryMovementDto,
  RecordInventoryCountLineDto,
  TransitionInventoryCountDto,
  UpdateInventoryThresholdsDto,
} from "./dto/inventory.dto.js";
import { MerchantInventoryService } from "./merchant-inventory.service.js";
import { MERCHANT_PERMISSIONS } from "./permissions.js";

@Controller("v1/merchant/inventory")
export class MerchantInventoryController {
  constructor(private readonly inventory: MerchantInventoryService) {}

  @Get("locations")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead)
  listLocations(@Req() request: AuthenticatedRequest) {
    return this.inventory.listLocations(request.authentication.userId);
  }

  @Post("locations")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  createLocation(@Body() input: CreateInventoryLocationDto, @Req() request: AuthenticatedRequest) {
    return this.inventory.createLocation(input, request.authentication.userId);
  }

  @Get("balances")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead)
  listBalances(@Req() request: AuthenticatedRequest) {
    return this.inventory.listBalances(request.authentication.userId);
  }

  @Patch("balances/:balanceId/thresholds")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  updateThresholds(
    @Param("balanceId", new ParseUUIDPipe()) balanceId: string,
    @Body() input: UpdateInventoryThresholdsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.updateThresholds(balanceId, input, request.authentication.userId);
  }

  @Get("alerts")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead)
  listAlerts(@Req() request: AuthenticatedRequest) {
    return this.inventory.listAlerts(request.authentication.userId);
  }

  @Get("counts")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead)
  listCounts(@Req() request: AuthenticatedRequest) {
    return this.inventory.listCounts(request.authentication.userId);
  }

  @Post("counts")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  createCount(@Body() input: CreateInventoryCountDto, @Req() request: AuthenticatedRequest) {
    return this.inventory.createCount(input, request.authentication.userId);
  }

  @Patch("counts/:countId/lines/:lineId")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  recordCountLine(
    @Param("countId", new ParseUUIDPipe()) countId: string,
    @Param("lineId", new ParseUUIDPipe()) lineId: string,
    @Body() input: RecordInventoryCountLineDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.recordCountLine(countId, lineId, input, request.authentication.userId);
  }

  @Post("counts/:countId/review")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  reviewCount(
    @Param("countId", new ParseUUIDPipe()) countId: string,
    @Body() input: TransitionInventoryCountDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.reviewCount(countId, input, request.authentication.userId);
  }

  @Post("counts/:countId/validate")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  validateCount(
    @Param("countId", new ParseUUIDPipe()) countId: string,
    @Body() input: TransitionInventoryCountDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.validateCount(countId, input, request.authentication.userId);
  }

  @Get("movements")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryRead)
  listMovements(@Req() request: AuthenticatedRequest) {
    return this.inventory.listMovements(request.authentication.userId);
  }

  @Post("movements")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.inventoryManage)
  recordMovement(
    @Body() input: CreateInventoryMovementDto,
    @Headers("idempotency-key") idempotencyKey: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.inventory.recordMovement(input, idempotencyKey, request.authentication.userId);
  }
}
