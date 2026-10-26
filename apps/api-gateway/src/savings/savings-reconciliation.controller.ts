import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import { LEDGER_PERMISSIONS } from "../ledger/permissions.js";
import { SavingsReconciliationService } from "./savings-reconciliation.service.js";
import {
  SAVINGS_REVIEW_PERMISSIONS,
  SavingsReconciliationReviewService,
} from "./savings-reconciliation-review.service.js";
import {
  ProposeSavingsReviewDto,
  DecideSavingsReviewDto,
} from "./dto/savings-reconciliation.dto.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  SAVINGS_REPAIR_PERMISSION,
  SavingsReconciliationRepairService,
} from "./savings-reconciliation-repair.service.js";
import { ExecuteSavingsRepairDto } from "./dto/savings-reconciliation-repair.dto.js";

@ApiTags("savings-internal")
@Controller("v1/admin/savings/reconciliation")
@RequireMfa()
@RequirePermissions(LEDGER_PERMISSIONS.auditRead)
export class SavingsReconciliationController {
  constructor(
    private readonly reconciliation: SavingsReconciliationService,
    private readonly reviews: SavingsReconciliationReviewService,
    private readonly repairs: SavingsReconciliationRepairService,
  ) {}

  @Get("reviews/:reviewId/resolution")
  @Header("Cache-Control", "private, no-store")
  resolution(@Param("reviewId", new ParseUUIDPipe()) id: string) {
    return this.repairs.get(id);
  }

  @Post("reviews/:reviewId/repair")
  @RequirePermissions(LEDGER_PERMISSIONS.auditRead, SAVINGS_REPAIR_PERMISSION)
  @Header("Cache-Control", "private, no-store")
  repair(
    @Param("reviewId", new ParseUUIDPipe()) id: string,
    @Body() body: ExecuteSavingsRepairDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.repairs.execute(id, request.authentication.userId, body.reason);
  }

  @Get("reviews/:reviewId")
  @Header("Cache-Control", "private, no-store")
  review(@Param("reviewId", new ParseUUIDPipe()) id: string) {
    return this.reviews.get(id);
  }

  @Post("reviews")
  @RequirePermissions(LEDGER_PERMISSIONS.auditRead, SAVINGS_REVIEW_PERMISSIONS.propose)
  @Header("Cache-Control", "private, no-store")
  propose(@Body() body: ProposeSavingsReviewDto, @Req() request: AuthenticatedRequest) {
    return this.reviews.propose(
      body.kind,
      body.operationId,
      request.authentication.userId,
      body.reason,
    );
  }

  @Post("reviews/:reviewId/decision")
  @RequirePermissions(LEDGER_PERMISSIONS.auditRead, SAVINGS_REVIEW_PERMISSIONS.decide)
  @Header("Cache-Control", "private, no-store")
  decide(
    @Param("reviewId", new ParseUUIDPipe()) id: string,
    @Body() body: DecideSavingsReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.reviews.decide(id, request.authentication.userId, body.approved, body.reason);
  }

  @Get("withdrawals/:requestId")
  @Header("Cache-Control", "private, no-store")
  withdrawal(@Param("requestId", new ParseUUIDPipe()) id: string) {
    return this.reconciliation.withdrawal(id);
  }

  @Get("rule-runs/:runId")
  @Header("Cache-Control", "private, no-store")
  ruleRun(@Param("runId", new ParseUUIDPipe()) id: string) {
    return this.reconciliation.ruleRun(id);
  }
}
