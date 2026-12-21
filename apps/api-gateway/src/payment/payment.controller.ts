import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
} from "@nestjs/common";
import { renderUnicodeOperationReceiptPdf } from "../financial-document/operation-receipt-pdf.js";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import {
  Public,
  RequireMfa,
  RequirePermissions,
  RequireSelfPermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { CreateInternalPaymentDto, CreateQrPaymentDto } from "./dto/payment.dto.js";
import { PaymentService } from "./payment.service.js";
import { PAYMENT_PERMISSIONS } from "./permissions.js";

@ApiTags("payments-internal")
@Controller("v1/payments")
export class PaymentController {
  constructor(private readonly payments: PaymentService) {}
  @Post("internal")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  createInternal(
    @Body() input: CreateInternalPaymentDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.payments.createInternalIdempotent(input, request.authentication.userId, key);
  }
  @Post("qr")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  createQr(
    @Body() input: CreateQrPaymentDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.payments.createQrIdempotent(input, request.authentication.userId, key);
  }
  @Post("qr/resolve-pending")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfCreate)
  resolvePendingQr(@Body() input: CreateQrPaymentDto, @Req() request: AuthenticatedRequest) {
    return this.payments.resolvePendingQr(input, request.authentication.userId);
  }
  @Get("me")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  listSelf(@Req() request: AuthenticatedRequest) {
    return this.payments.listSelf(request.authentication.userId);
  }
  @Get("me/receipts")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  listSelfReceipts(@Req() request: AuthenticatedRequest) {
    return this.payments.listSelfReceipts(request.authentication.userId);
  }
  @Get("me/receipts/:receiptId")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getSelfReceipt(
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payments.getSelfReceipt(receiptId, request.authentication.userId);
  }
  @Public()
  @Get("qr-receipts/verify/:verificationCode")
  @Header("Cache-Control", "private, no-store")
  @ApiOkResponse()
  verifyReceipt(@Param("verificationCode") verificationCode: string) {
    return this.payments.verifyReceipt(verificationCode);
  }
  @Get("me/receipts/:receiptId/pdf")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async receiptPdf(
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const value = await this.payments.getSelfReceipt(receiptId, request.authentication.userId);
    const bytes = await renderUnicodeOperationReceiptPdf({ kind: "PAYMENT", value });
    return new StreamableFile(bytes, {
      type: "application/pdf",
      disposition: 'attachment; filename="mansa-recu-paiement.pdf"',
      length: bytes.length,
    });
  }
  @Get("me/:paymentId")
  @RequireSelfPermissions(PAYMENT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getSelf(
    @Param("paymentId", new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.payments.getSelf(id, request.authentication.userId);
  }
  @Get()
  @RequireMfa()
  @RequirePermissions(PAYMENT_PERMISSIONS.read)
  @ApiOkResponse()
  listAll() {
    return this.payments.listAll();
  }
  @Get("audit")
  @RequireMfa()
  @RequirePermissions(PAYMENT_PERMISSIONS.auditRead)
  @ApiOkResponse()
  listAudit() {
    return this.payments.listAudit();
  }
}
