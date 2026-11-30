import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import { IsBoolean, IsISO8601, IsOptional, IsString, Length, Matches } from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { LoyaltyGovernanceService } from "./loyalty-governance.service.js";
import { LOYALTY_PERMISSIONS } from "./loyalty-permissions.js";

class ReasonDto {
  @IsString() @Length(3, 500) reason!: string;
}
class LoyaltyProgramDraftDto extends ReasonDto {
  @Matches(/^[A-Z0-9_-]{2,100}$/i) code!: string;
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsString() @Length(1, 160) name!: string;
  @IsBoolean() requiresConsent!: boolean;
  @IsString() @Length(1, 100) termsVersion!: string;
  @Matches(/^(POINTS|CASHBACK|COUPONS|DISCOUNTS|TIERED_STATUS|PARTNER_REWARDS|MISSIONS|HYBRID)$/)
  type!:
    | "POINTS"
    | "CASHBACK"
    | "COUPONS"
    | "DISCOUNTS"
    | "TIERED_STATUS"
    | "PARTNER_REWARDS"
    | "MISSIONS"
    | "HYBRID";
  @IsOptional() @IsISO8601() validFrom?: string;
  @IsOptional() @IsISO8601() validUntil?: string;
}

@Controller("v1/admin/loyalty/programs")
@RequireMfa()
export class LoyaltyGovernanceController {
  constructor(private readonly governance: LoyaltyGovernanceService) {}

  @Get()
  @RequirePermissions(LOYALTY_PERMISSIONS.programRead)
  list() {
    return this.governance.list();
  }

  @Post("drafts")
  @RequirePermissions(LOYALTY_PERMISSIONS.programCreate)
  create(@Body() body: LoyaltyProgramDraftDto, @Req() request: AuthenticatedRequest) {
    return this.governance.createDraft(
      this.input(body),
      request.authentication.userId,
      body.reason,
    );
  }

  @Patch(":programId")
  @RequirePermissions(LOYALTY_PERMISSIONS.programUpdate)
  update(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Body() body: LoyaltyProgramDraftDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.updateDraft(
      programId,
      this.input(body),
      request.authentication.userId,
      body.reason,
    );
  }

  @Post(":programId/submit")
  @RequirePermissions(LOYALTY_PERMISSIONS.programSubmit)
  submit(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.submit(programId, request.authentication.userId, body.reason);
  }
  @Post(":programId/review")
  @RequirePermissions(LOYALTY_PERMISSIONS.programReview)
  review(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.review(programId, request.authentication.userId, body.reason);
  }
  @Post(":programId/activate")
  @RequirePermissions(LOYALTY_PERMISSIONS.programActivate)
  activate(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.activate(programId, request.authentication.userId, body.reason);
  }
  @Post(":programId/pause")
  @RequirePermissions(LOYALTY_PERMISSIONS.programPause)
  pause(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.pause(programId, request.authentication.userId, body.reason);
  }

  private input(body: LoyaltyProgramDraftDto) {
    return {
      code: body.code,
      countryCode: body.countryCode,
      name: body.name,
      requiresConsent: body.requiresConsent,
      termsVersion: body.termsVersion,
      type: body.type,
      validFrom: body.validFrom === undefined ? null : new Date(body.validFrom),
      validUntil: body.validUntil === undefined ? null : new Date(body.validUntil),
    };
  }
}
