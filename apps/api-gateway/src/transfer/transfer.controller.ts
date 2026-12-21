import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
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
import {
  AcceptClientPaymentRequestDto,
  QuoteClientPaymentRequestDto,
  CreateClientPaymentRequestDto,
  CreateClientBeneficiaryDto,
  CreateBeneficiaryReportDto,
  UpdateBeneficiaryReportDto,
  CreateExpenseShareDto,
  CreateExpenseGroupDto,
  BindMansaTransferPricingLedgerDto,
  CreateMansaTransferDto,
  ReconcileMansaTransferDto,
  CreateScheduledTransferDto,
  DecideTransferReviewDto,
  QuoteMansaTransferDto,
  UpdateClientBeneficiaryDto,
} from "./dto/transfer.dto.js";
import { TRANSFER_PERMISSIONS } from "./permissions.js";
import { TransferService } from "./transfer.service.js";
import { IsInt, IsOptional, IsString, Length, Max, Min } from "class-validator";

class UpdateRequestExpiryPolicyDto {
  @IsInt() @Min(1) @Max(90) requestDays!: number;
  @IsInt() @Min(1) @Max(90) shareDays!: number;
  @IsOptional() @IsInt() @Min(0) @Max(10) reminderLimit?: number;
  @IsOptional() @IsInt() @Min(1) @Max(720) reminderCooldownHours?: number;
  @IsInt() @Min(1) version!: number;
  @IsString() @Length(5, 500) reason!: string;
}

class UpdateScheduledRetryPolicyDto {
  @IsInt() @Min(1) @Max(1440) delayMinutes!: number;
  @IsInt() @Min(0) @Max(20) maxRetries!: number;
  @IsInt() @Min(1) version!: number;
  @IsString() @Length(5, 500) reason!: string;
}

class ReconcileScheduledRunDto {
  @IsString() @Length(5, 500) reason!: string;
}

@ApiTags("transfers")
@Controller("v1/transfers")
export class TransferController {
  constructor(private readonly transfers: TransferService) {}
  @Get("admin/scheduled-reconciliation")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.scheduledReconciliationManage)
  @Header("Cache-Control", "no-store")
  listScheduledReconciliation(@Query("cursor") cursor?: unknown) {
    return this.transfers.listScheduledReconciliation(cursor);
  }
  @Post("admin/scheduled-reconciliation/:runId")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.scheduledReconciliationManage)
  @Header("Cache-Control", "no-store")
  reconcileScheduledRun(
    @Param("runId") runId: string,
    @Body() input: ReconcileScheduledRunDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.reconcileScheduledRun(runId, input.reason, request.authentication.userId);
  }
  @Get("admin/scheduled-retry-policy")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.scheduledRetryManage)
  @Header("Cache-Control", "no-store")
  readScheduledRetryPolicy() {
    return this.transfers.readScheduledRetryPolicy();
  }
  @Patch("admin/scheduled-retry-policy")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.scheduledRetryManage)
  @Header("Cache-Control", "no-store")
  updateScheduledRetryPolicy(
    @Body() input: UpdateScheduledRetryPolicyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.updateScheduledRetryPolicy(input, request.authentication.userId);
  }
  @Get("admin/request-expiry-policy")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.requestExpiryManage)
  @Header("Cache-Control", "no-store")
  readRequestExpiryPolicy() {
    return this.transfers.readRequestExpiryPolicy();
  }
  @Patch("admin/request-expiry-policy")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.requestExpiryManage)
  @Header("Cache-Control", "no-store")
  updateRequestExpiryPolicy(
    @Body() input: UpdateRequestExpiryPolicyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.updateRequestExpiryPolicy(input, request.authentication.userId);
  }
  @Get("request-expiry-policy/me")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  async readClientRequestExpiryPolicy() {
    const { requestDays, shareDays, reminderLimit, reminderCooldownHours } =
      await this.transfers.readRequestExpiryPolicy();
    return { requestDays, shareDays, reminderLimit, reminderCooldownHours };
  }
  @Post("pricing/internal-transfer/ledger-binding")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.pricingManage)
  bindInternalTransferPricingLedger(
    @Body() input: BindMansaTransferPricingLedgerDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.bindInternalTransferPricingLedger(input, request.authentication.userId);
  }
  @Post("mansa/quote")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiOkResponse()
  quote(@Body() input: QuoteMansaTransferDto, @Req() request: AuthenticatedRequest) {
    return this.transfers.quoteMansa(input, request.authentication.userId);
  }
  @Post("mansa")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  create(
    @Body() input: CreateMansaTransferDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.transfers.createMansaIdempotent(input, request.authentication.userId, key);
  }
  @Post("mansa/reconcile")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  reconcileMansa(@Body() input: ReconcileMansaTransferDto, @Req() request: AuthenticatedRequest) {
    return this.transfers.reconcileMansaTransfer(input, request.authentication.userId);
  }
  @Post("mansa/:transferId/reconfirm")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  reconfirm(
    @Param("transferId", new ParseUUIDPipe()) transferId: string,
    @Body() input: CreateMansaTransferDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.reconfirmReviewedMansa(transferId, input, request.authentication.userId);
  }
  @Post(":transferId/cancel")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiOkResponse()
  cancel(
    @Param("transferId", new ParseUUIDPipe()) transferId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.cancelSelf(transferId, request.authentication.userId);
  }
  @Post(":transferId/review")
  @RequireMfa()
  @RequirePermissions(TRANSFER_PERMISSIONS.reviewManage)
  decideReview(
    @Param("transferId", new ParseUUIDPipe()) id: string,
    @Body() input: DecideTransferReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.decideReview(id, input, request.authentication.userId);
  }
  @Post("scheduled")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  createScheduled(@Body() input: CreateScheduledTransferDto, @Req() request: AuthenticatedRequest) {
    return this.transfers.createScheduled(input, request.authentication.userId);
  }
  @Get("scheduled/me")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  listScheduled(@Req() request: AuthenticatedRequest) {
    return this.transfers.listScheduled(request.authentication.userId);
  }
  @Get("scheduled/:publicReference/runs")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  listScheduledRuns(
    @Param("publicReference") publicReference: string,
    @Query("cursor") cursor: unknown,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.listScheduledRuns(publicReference, request.authentication.userId, cursor);
  }
  @Post("scheduled/:publicReference/pause")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  pauseScheduled(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.transitionScheduled(
      publicReference,
      request.authentication.userId,
      "PAUSED",
    );
  }
  @Post("scheduled/:publicReference/resume")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  resumeScheduled(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.transitionScheduled(
      publicReference,
      request.authentication.userId,
      "ACTIVE",
    );
  }
  @Post("scheduled/:publicReference/cancel")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  cancelScheduled(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.transitionScheduled(
      publicReference,
      request.authentication.userId,
      "CANCELLED",
    );
  }
  @Post("beneficiaries")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  createBeneficiary(
    @Body() input: CreateClientBeneficiaryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.createBeneficiary(input, request.authentication.userId);
  }
  @Get("beneficiaries/me")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  listBeneficiaries(@Req() request: AuthenticatedRequest) {
    return this.transfers.listBeneficiaries(request.authentication.userId);
  }
  @Patch("beneficiaries/:beneficiaryId")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  updateBeneficiary(
    @Param("beneficiaryId", new ParseUUIDPipe()) id: string,
    @Body() input: UpdateClientBeneficiaryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.updateBeneficiary(id, input, request.authentication.userId);
  }
  @Post("beneficiaries/:beneficiaryId/reports")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  reportBeneficiary(
    @Param("beneficiaryId", new ParseUUIDPipe()) id: string,
    @Body() input: CreateBeneficiaryReportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.reportBeneficiary(id, input, request.authentication.userId);
  }
  @Get("beneficiary-reports")
  @RequirePermissions(TRANSFER_PERMISSIONS.reportRead)
  listBeneficiaryReports() {
    return this.transfers.listBeneficiaryReports();
  }
  @Patch("beneficiary-reports/:reportId")
  @RequirePermissions(TRANSFER_PERMISSIONS.reportManage)
  updateBeneficiaryReport(
    @Param("reportId", new ParseUUIDPipe()) id: string,
    @Body() input: UpdateBeneficiaryReportDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.updateBeneficiaryReport(id, input, request.authentication.userId);
  }
  @Post("expense-shares")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  createExpenseShare(@Body() input: CreateExpenseShareDto, @Req() request: AuthenticatedRequest) {
    return this.transfers.createExpenseShare(input, request.authentication.userId);
  }
  @Post("expense-shares/reconcile")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  async reconcileExpenseShare(
    @Body() input: CreateExpenseShareDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return {
      share: await this.transfers.reconcileExpenseShare(input, request.authentication.userId),
    };
  }
  @Post("expense-groups")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  createExpenseGroup(@Body() input: CreateExpenseGroupDto, @Req() request: AuthenticatedRequest) {
    return this.transfers.createExpenseGroup(input, request.authentication.userId);
  }
  @Get("expense-groups/me")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  listExpenseGroups(@Req() request: AuthenticatedRequest) {
    return this.transfers.listExpenseGroups(request.authentication.userId);
  }
  @Get("expense-shares/me")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  listExpenseShares(@Req() request: AuthenticatedRequest) {
    return this.transfers.listExpenseShares(request.authentication.userId);
  }
  @Get("expense-shares/me/activity")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  listExpenseShareActivity(
    @Query("reference") reference: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.listExpenseShareActivity(request.authentication.userId, reference);
  }
  @Get("expense-shares/me/source/:transactionId")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  findExpenseShareForSource(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.findExpenseShareForSource(transactionId, request.authentication.userId);
  }
  @Get("expense-shares/me/reference/:publicReference")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  findOwnedExpenseShare(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.findOwnedExpenseShare(publicReference, request.authentication.userId);
  }
  @Post("expense-shares/:publicReference/cancel")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  cancelExpenseShare(@Param("publicReference") ref: string, @Req() request: AuthenticatedRequest) {
    return this.transfers.transitionExpenseShare(ref, request.authentication.userId, "CANCELLED");
  }
  @Post("expense-shares/:publicReference/close")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  closeExpenseShare(@Param("publicReference") ref: string, @Req() request: AuthenticatedRequest) {
    return this.transfers.transitionExpenseShare(ref, request.authentication.userId, "CLOSED");
  }
  @Post("expense-shares/:publicReference/send/:participantId")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  sendExpenseShareParticipantRequest(
    @Param("publicReference") ref: string,
    @Param("participantId", new ParseUUIDPipe()) participantId: string,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
    @Body() body?: unknown,
  ) {
    return this.transfers.sendExpenseShareParticipantRequestIdempotent(
      ref,
      participantId,
      request.authentication.userId,
      key,
      body,
    );
  }
  @Post("expense-shares/:publicReference/remind/:participantId")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  remindExpenseShareParticipant(
    @Param("publicReference") ref: string,
    @Param("participantId", new ParseUUIDPipe()) participantId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.remindExpenseShareParticipant(
      ref,
      participantId,
      request.authentication.userId,
    );
  }
  @Post("payment-requests")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  createPaymentRequest(
    @Body() input: CreateClientPaymentRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.createClientPaymentRequest(input, request.authentication.userId);
  }
  @Post("payment-requests/reconcile")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  reconcilePaymentRequest(
    @Body() input: CreateClientPaymentRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.reconcileClientPaymentRequest(input, request.authentication.userId);
  }
  @Post("payment-requests/:publicReference/quote")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  quotePaymentRequest(
    @Param("publicReference") publicReference: string,
    @Body() input: QuoteClientPaymentRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.quoteClientPaymentRequest(
      publicReference,
      input,
      request.authentication.userId,
    );
  }
  @Get("payment-requests/me")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @ApiOkResponse()
  listPaymentRequests(
    @Req() request: AuthenticatedRequest,
    @Query("reference") reference?: unknown,
  ) {
    return this.transfers.listClientPaymentRequests(request.authentication.userId, reference);
  }
  @Get("payment-requests/shared/:publicReference")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  readSharedPaymentRequest(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.readSharedPaymentRequest(publicReference, request.authentication.userId);
  }
  @Get("payment-requests/:publicReference/terminal")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  async readTerminalPaymentRequest(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return {
      terminal: await this.transfers.readTerminalPaymentRequest(
        publicReference,
        request.authentication.userId,
      ),
    };
  }
  @Post("payment-requests/:publicReference/accept/reconcile")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "no-store")
  async reconcileRequestAcceptance(
    @Param("publicReference") publicReference: string,
    @Body() input: AcceptClientPaymentRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return {
      accepted: await this.transfers.reconcileRequestAcceptance(
        publicReference,
        input,
        request.authentication.userId,
      ),
    };
  }
  @Post("payment-requests/:publicReference/accept")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiOkResponse()
  acceptPaymentRequest(
    @Param("publicReference") publicReference: string,
    @Body() input: AcceptClientPaymentRequestDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key: string | undefined,
  ) {
    return this.transfers.acceptClientPaymentRequestIdempotent(
      publicReference,
      input,
      request.authentication.userId,
      key,
    );
  }
  @Post("payment-requests/:publicReference/decline")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiOkResponse()
  declinePaymentRequest(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.declineClientPaymentRequest(
      publicReference,
      request.authentication.userId,
    );
  }
  @Post("payment-requests/:publicReference/cancel")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfCreate)
  @ApiOkResponse()
  cancelPaymentRequest(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.cancelClientPaymentRequest(
      publicReference,
      request.authentication.userId,
    );
  }
  @Get("me")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @ApiOkResponse()
  listSelf(@Req() request: AuthenticatedRequest) {
    return this.transfers.listSelf(request.authentication.userId);
  }
  @Get("me/receipts")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @ApiOkResponse()
  listSelfReceipts(@Req() request: AuthenticatedRequest) {
    return this.transfers.listSelfReceipts(request.authentication.userId);
  }
  @Get("me/receipts/:receiptId")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getSelfReceipt(
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.getSelfReceipt(receiptId, request.authentication.userId);
  }
  @Public()
  @Get("receipts/verify/:verificationCode")
  @ApiOkResponse()
  verifyReceipt(@Param("verificationCode") verificationCode: string) {
    return this.transfers.verifyReceipt(verificationCode);
  }
  @Get("me/receipts/:receiptId/pdf")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async receiptPdf(
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const value = await this.transfers.getSelfReceipt(receiptId, request.authentication.userId);
    const bytes = await renderUnicodeOperationReceiptPdf({ kind: "TRANSFER", value });
    return new StreamableFile(bytes, {
      type: "application/pdf",
      disposition: 'attachment; filename="mansa-recu-transfert.pdf"',
      length: bytes.length,
    });
  }
  @Get("me/:transferId")
  @RequireSelfPermissions(TRANSFER_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getSelf(
    @Param("transferId", new ParseUUIDPipe()) id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.transfers.getSelf(id, request.authentication.userId);
  }
  @Get(":transferId/admin")
  @RequirePermissions(TRANSFER_PERMISSIONS.read, TRANSFER_PERMISSIONS.auditRead)
  @ApiOkResponse()
  getAdminTransfer(@Param("transferId") reference: string) {
    return this.transfers.getAdminTransfer(reference);
  }
  @Get("audit")
  @RequirePermissions(TRANSFER_PERMISSIONS.auditRead)
  @ApiOkResponse()
  listAudit() {
    return this.transfers.listAudit();
  }
  @Get()
  @RequirePermissions(TRANSFER_PERMISSIONS.read)
  @ApiOkResponse()
  listAll() {
    return this.transfers.listAll();
  }
}
