import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { RequirePermissions, RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  CancelMerchantQrDto,
  CreateDynamicMerchantQrDto,
  CreateMerchantProfileDto,
  MerchantReceiptQueryDto,
  MerchantQrSummaryQueryDto,
  ResolveMerchantQrDto,
  ReviewMerchantKybDto,
  UpdateMerchantStatusDto,
} from "./dto/merchant.dto.js";
import { MerchantService } from "./merchant.service.js";
import { MERCHANT_PERMISSIONS } from "./permissions.js";

@Controller("v1/merchants")
export class MerchantController {
  constructor(private readonly merchants: MerchantService) {}
  @Post("me") @RequireSelfPermissions(MERCHANT_PERMISSIONS.selfCreate) createSelf(
    @Body() input: CreateMerchantProfileDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.merchants.createSelf(input, request.authentication.userId);
  }
  @Post("me/qr/dynamic")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.qrCreate)
  createDynamicQr(@Body() input: CreateDynamicMerchantQrDto, @Req() request: AuthenticatedRequest) {
    return this.merchants.createDynamicQr(input, request.authentication.userId);
  }
  @Post("qr/resolve")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.qrResolve)
  resolveQr(@Body() input: ResolveMerchantQrDto) {
    return this.merchants.resolveQr(input.qrPayload);
  }
  @Get("me/qr")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.qrRead)
  listSelfQr(@Req() request: AuthenticatedRequest) {
    return this.merchants.listSelfQr(request.authentication.userId);
  }
  @Get("me/qr-summary")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.qrRead)
  getSelfQrSummary(
    @Query() query: MerchantQrSummaryQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.merchants.getSelfQrSummary(request.authentication.userId, query.period);
  }
  @Get("me/receipts")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.qrRead)
  listSelfReceipts(@Query() query: MerchantReceiptQueryDto, @Req() request: AuthenticatedRequest) {
    return this.merchants.listSelfReceipts(
      request.authentication.userId,
      query.period,
      query.cursor,
    );
  }
  @Patch("me/qr/:qrId/cancel")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.qrCancel)
  cancelSelfQr(
    @Param("qrId", new ParseUUIDPipe()) qrId: string,
    @Body() input: CancelMerchantQrDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.merchants.cancelSelfQr(qrId, input.reason, request.authentication.userId);
  }
  @Get("me") @RequireSelfPermissions(MERCHANT_PERMISSIONS.selfRead) getSelf(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.merchants.getSelf(request.authentication.userId);
  }
  @Get("identity/:reference")
  @RequireSelfPermissions(MERCHANT_PERMISSIONS.identityRead)
  getIdentity(@Param("reference") reference: string) {
    return this.merchants.getIdentity(reference);
  }
  @Get() @RequirePermissions(MERCHANT_PERMISSIONS.read) list() {
    return this.merchants.list();
  }
  @Get("audit") @RequirePermissions(MERCHANT_PERMISSIONS.auditRead) listAudit() {
    return this.merchants.listAudit();
  }
  @Patch(":id/kyb") @RequirePermissions(MERCHANT_PERMISSIONS.kybReview) reviewKyb(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: ReviewMerchantKybDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.merchants.reviewKyb(id, input, request.authentication.userId);
  }
  @Patch(":id/status") @RequirePermissions(MERCHANT_PERMISSIONS.manage) updateStatus(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: UpdateMerchantStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.merchants.updateStatus(id, input, request.authentication.userId);
  }
}
