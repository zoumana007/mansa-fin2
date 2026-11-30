import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import {
  IsBoolean,
  IsISO8601,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { LoyaltyRuleGovernanceService } from "./loyalty-rule-governance.service.js";
import { LOYALTY_PERMISSIONS } from "./loyalty-permissions.js";

class ReasonDto {
  @IsString() @Length(3, 500) reason!: string;
}
class RewardRuleDraftDto extends ReasonDto {
  @Matches(/^[A-Z0-9_-]{2,100}$/i) code!: string;
  @IsObject() conditions!: Record<string, unknown>;
  @IsObject() formula!: Record<string, unknown>;
  @IsOptional() @Matches(/^[0-9]+$/) maximumPoints?: string;
  @IsInt() @Min(0) @Max(10_000) priority!: number;
  @IsBoolean() stackable!: boolean;
  @IsOptional() @IsISO8601() validFrom?: string;
  @IsOptional() @IsISO8601() validUntil?: string;
}

@Controller("v1/admin/loyalty/programs/:programId/rules")
@RequireMfa()
export class LoyaltyRuleGovernanceController {
  constructor(private readonly governance: LoyaltyRuleGovernanceService) {}

  @Get()
  @RequirePermissions(LOYALTY_PERMISSIONS.ruleRead)
  list(@Param("programId", new ParseUUIDPipe()) programId: string) {
    return this.governance.list(programId);
  }

  @Post("drafts")
  @RequirePermissions(LOYALTY_PERMISSIONS.ruleCreate)
  create(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Body() body: RewardRuleDraftDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.createDraft(
      programId,
      this.input(body),
      request.authentication.userId,
      body.reason,
    );
  }

  @Post(":ruleId/versions/drafts")
  @RequirePermissions(LOYALTY_PERMISSIONS.ruleUpdate)
  version(
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Body() body: RewardRuleDraftDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.createNextDraft(
      ruleId,
      this.input(body),
      request.authentication.userId,
      body.reason,
    );
  }

  @Post("versions/:versionId/submit")
  @RequirePermissions(LOYALTY_PERMISSIONS.ruleUpdate)
  submit(
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.submit(versionId, request.authentication.userId, body.reason);
  }
  @Post("versions/:versionId/review")
  @RequirePermissions(LOYALTY_PERMISSIONS.ruleReview)
  review(
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.review(versionId, request.authentication.userId, body.reason);
  }
  @Post("versions/:versionId/activate")
  @RequirePermissions(LOYALTY_PERMISSIONS.ruleReview)
  activate(
    @Param("versionId", new ParseUUIDPipe()) versionId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.activate(versionId, request.authentication.userId, body.reason);
  }
  @Post(":ruleId/pause")
  @RequirePermissions(LOYALTY_PERMISSIONS.ruleReview)
  pause(
    @Param("ruleId", new ParseUUIDPipe()) ruleId: string,
    @Body() body: ReasonDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.governance.pause(ruleId, request.authentication.userId, body.reason);
  }

  private input(body: RewardRuleDraftDto) {
    return {
      code: body.code,
      conditions: body.conditions,
      formula: body.formula,
      maximumPoints: body.maximumPoints ?? null,
      priority: body.priority,
      stackable: body.stackable,
      validFrom: body.validFrom === undefined ? null : new Date(body.validFrom),
      validUntil: body.validUntil === undefined ? null : new Date(body.validUntil),
    };
  }
}
