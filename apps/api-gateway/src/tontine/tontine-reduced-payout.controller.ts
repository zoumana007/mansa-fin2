import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  StreamableFile,
} from "@nestjs/common";
import { IsBoolean, IsString, Length, Matches } from "class-validator";
import {
  RequireAuthenticated,
  RequireMfa,
  RequirePermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineReducedPayoutService } from "./tontine-reduced-payout.service.js";
import { TontineReducedPayoutSettlementService } from "./tontine-reduced-payout-settlement.service.js";

class ContextDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/) environment!: string;
}
class PrepareDto extends ContextDto {
  @Matches(/^[a-f0-9]{64}$/) expectedSnapshotHash!: string;
  @IsString() @Length(3, 500) note!: string;
}
class ReviewDto extends PrepareDto {
  @IsBoolean() approve!: boolean;
}
@Controller("v1/tontines")
@RequireAuthenticated()
@RequireMfa()
export class TontineReducedPayoutController {
  constructor(
    private readonly reduced: TontineReducedPayoutService,
    private readonly settlements: TontineReducedPayoutSettlementService,
  ) {}
  @Get(":reference/reduced-preparations/:preparation/execution")
  @RequirePermissions(TONTINE_PERMISSIONS.reducedPayoutExecute)
  @Header("Cache-Control", "private, no-store")
  executionRead(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settlements.read(request.authentication.userId, reference, preparation, input);
  }
  @Post(":reference/reduced-preparations/:preparation/execute")
  @RequirePermissions(TONTINE_PERMISSIONS.reducedPayoutExecute)
  @Header("Cache-Control", "private, no-store")
  execute(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Body() input: PrepareDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settlements.execute(request.authentication.userId, reference, preparation, input);
  }
  @Get(":reference/reduced-preparations/:preparation/receipt")
  @Header("Cache-Control", "private, no-store")
  receipt(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.settlements.beneficiaryReceipt(
      request.authentication.userId,
      reference,
      preparation,
    );
  }
  @Get(":reference/reduced-preparations/:preparation/receipt/pdf")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  async receiptPdf(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const pdf = await this.settlements.beneficiaryReceiptPdf(
      request.authentication.userId,
      reference,
      preparation,
    );
    return new StreamableFile(pdf, {
      type: "application/pdf",
      disposition: 'attachment; filename="mansa-recu-tour-reduit.pdf"',
      length: pdf.length,
    });
  }
  @Get(":reference/refund-replans/:decision/reduced-preparation")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  readForDecision(
    @Param("reference") reference: string,
    @Param("decision") decision: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reduced.readForDecision(request.authentication.userId, reference, decision, input);
  }
  @Post(":reference/refund-replans/:decision/reduced-preparation")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  prepare(
    @Param("reference") reference: string,
    @Param("decision") decision: string,
    @Body() input: PrepareDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reduced.prepare(request.authentication.userId, reference, decision, input);
  }
  @Get(":reference/reduced-preparations/:preparation/compliance")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  complianceRead(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reduced.read(
      request.authentication.userId,
      reference,
      preparation,
      input,
      "COMPLIANCE",
    );
  }
  @Get(":reference/reduced-preparations/:preparation/fraud")
  @RequirePermissions(TONTINE_PERMISSIONS.fraudReview)
  @Header("Cache-Control", "private, no-store")
  fraudRead(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reduced.read(request.authentication.userId, reference, preparation, input, "FRAUD");
  }
  @Post(":reference/reduced-preparations/:preparation/compliance-review")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  complianceReview(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Body() input: ReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reduced.review(
      request.authentication.userId,
      reference,
      preparation,
      "COMPLIANCE",
      input,
    );
  }
  @Post(":reference/reduced-preparations/:preparation/fraud-review")
  @RequirePermissions(TONTINE_PERMISSIONS.fraudReview)
  @Header("Cache-Control", "private, no-store")
  fraudReview(
    @Param("reference") reference: string,
    @Param("preparation") preparation: string,
    @Body() input: ReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reduced.review(
      request.authentication.userId,
      reference,
      preparation,
      "FRAUD",
      input,
    );
  }
}
