import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { IsISO8601, IsOptional, IsString, Length, Matches } from "class-validator";
import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { LoyaltyCampaignGovernanceService } from "./loyalty-campaign-governance.service.js";
import { LOYALTY_PERMISSIONS } from "./loyalty-permissions.js";
class ReasonDto {
  @IsString() @Length(3, 500) reason!: string;
}
class CampaignDraftDto extends ReasonDto {
  @Matches(/^[A-Z0-9_-]{2,100}$/i) code!: string;
  @IsString() @Length(1, 160) name!: string;
  @Matches(/^[0-9]+$/) maximumPoints!: string;
  @IsOptional() @IsISO8601() validFrom?: string;
  @IsOptional() @IsISO8601() validUntil?: string;
}
@Controller("v1/admin/loyalty/programs/:programId/campaigns")
@RequireMfa()
export class LoyaltyCampaignGovernanceController {
  constructor(private readonly governance: LoyaltyCampaignGovernanceService) {}
  @Get() @RequirePermissions(LOYALTY_PERMISSIONS.campaignRead) list(
    @Param("programId", new ParseUUIDPipe()) id: string,
  ) {
    return this.governance.list(id);
  }
  @Post("drafts") @RequirePermissions(LOYALTY_PERMISSIONS.campaignCreate) create(
    @Param("programId", new ParseUUIDPipe()) id: string,
    @Body() body: CampaignDraftDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.governance.createDraft(
      id,
      {
        code: body.code,
        maximumPoints: body.maximumPoints,
        name: body.name,
        validFrom: body.validFrom === undefined ? null : new Date(body.validFrom),
        validUntil: body.validUntil === undefined ? null : new Date(body.validUntil),
      },
      req.authentication.userId,
      body.reason,
    );
  }
  @Post(":campaignId/review") @RequirePermissions(LOYALTY_PERMISSIONS.campaignReview) review(
    @Param("campaignId", new ParseUUIDPipe()) id: string,
    @Body() body: ReasonDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.governance.review(id, req.authentication.userId, body.reason);
  }
  @Post(":campaignId/activate") @RequirePermissions(LOYALTY_PERMISSIONS.campaignReview) activate(
    @Param("campaignId", new ParseUUIDPipe()) id: string,
    @Body() body: ReasonDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.governance.activate(id, req.authentication.userId, body.reason);
  }
  @Post(":campaignId/pause") @RequirePermissions(LOYALTY_PERMISSIONS.campaignReview) pause(
    @Param("campaignId", new ParseUUIDPipe()) id: string,
    @Body() body: ReasonDto,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.governance.pause(id, req.authentication.userId, body.reason);
  }
}
