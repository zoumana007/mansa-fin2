import { Body, Controller, Get, Header, Param, Post, Query, Req } from "@nestjs/common";
import { IsBoolean, IsString, Length, Matches } from "class-validator";
import {
  RequireAuthenticated,
  RequireMfa,
  RequirePermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineDeferredRoundService } from "./tontine-deferred-round.service.js";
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
export class TontineDeferredRoundController {
  constructor(private readonly deferred: TontineDeferredRoundService) {}
  @Get(":reference/refund-replans/:decision/deferred-application")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  readForDecision(
    @Param("reference") reference: string,
    @Param("decision") decision: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.readForDecision(request.authentication.userId, reference, decision, input);
  }
  @Post(":reference/refund-replans/:decision/deferred-application")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  prepare(
    @Param("reference") reference: string,
    @Param("decision") decision: string,
    @Body() input: PrepareDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.prepare(request.authentication.userId, reference, decision, input);
  }
  @Get(":reference/deferred-applications/:application/compliance")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  complianceRead(
    @Param("reference") reference: string,
    @Param("application") application: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.read(
      request.authentication.userId,
      reference,
      application,
      input,
      "COMPLIANCE",
    );
  }
  @Get(":reference/deferred-applications/:application/fraud")
  @RequirePermissions(TONTINE_PERMISSIONS.fraudReview)
  @Header("Cache-Control", "private, no-store")
  fraudRead(
    @Param("reference") reference: string,
    @Param("application") application: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.read(
      request.authentication.userId,
      reference,
      application,
      input,
      "FRAUD",
    );
  }
  @Get(":reference/deferred-applications/:application/execution")
  @RequirePermissions(TONTINE_PERMISSIONS.deferredRoundApply)
  @Header("Cache-Control", "private, no-store")
  executionRead(
    @Param("reference") reference: string,
    @Param("application") application: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.read(
      request.authentication.userId,
      reference,
      application,
      input,
      "EXECUTION",
    );
  }
  @Post(":reference/deferred-applications/:application/compliance-review")
  @RequirePermissions(TONTINE_PERMISSIONS.complianceReview)
  @Header("Cache-Control", "private, no-store")
  complianceReview(
    @Param("reference") reference: string,
    @Param("application") application: string,
    @Body() input: ReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.review(
      request.authentication.userId,
      reference,
      application,
      "COMPLIANCE",
      input,
    );
  }
  @Post(":reference/deferred-applications/:application/fraud-review")
  @RequirePermissions(TONTINE_PERMISSIONS.fraudReview)
  @Header("Cache-Control", "private, no-store")
  fraudReview(
    @Param("reference") reference: string,
    @Param("application") application: string,
    @Body() input: ReviewDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.review(
      request.authentication.userId,
      reference,
      application,
      "FRAUD",
      input,
    );
  }
  @Post(":reference/deferred-applications/:application/apply")
  @RequirePermissions(TONTINE_PERMISSIONS.deferredRoundApply)
  @Header("Cache-Control", "private, no-store")
  apply(
    @Param("reference") reference: string,
    @Param("application") application: string,
    @Body() input: PrepareDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.deferred.apply(request.authentication.userId, reference, application, input);
  }
}
