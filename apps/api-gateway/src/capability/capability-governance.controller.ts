import { Body, Controller, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import { IsIn, IsOptional, IsString, Length } from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { CapabilityGovernanceService } from "./capability-governance.service.js";
import { CAPABILITY_PERMISSIONS } from "./permissions.js";

class CapabilityRuleTransitionDto {
  @IsString() @Length(3, 500) reason!: string;
}

class CapabilityRulePresentationDto extends CapabilityRuleTransitionDto {
  @IsIn(["STANDARD", "COMING_SOON", "UNAVAILABLE", "CUSTOM_MESSAGE"])
  clientPresentation!: "STANDARD" | "COMING_SOON" | "UNAVAILABLE" | "CUSTOM_MESSAGE";

  @IsOptional() @IsString() @Length(1, 280)
  clientMessage?: string;
}

@Controller("v1/admin/capability-rules")
@RequireMfa()
export class CapabilityGovernanceController {
  constructor(private readonly governance: CapabilityGovernanceService) {}

  @Patch(":ruleId/presentation")
  @RequirePermissions(CAPABILITY_PERMISSIONS.ruleCreate)
  updatePresentation(@Param("ruleId", new ParseUUIDPipe()) ruleId: string, @Body() body: CapabilityRulePresentationDto, @Req() request: AuthenticatedRequest) {
    return this.governance.updatePresentation(ruleId, request.authentication.userId, body);
  }

  @Post(":ruleId/submit")
  @RequirePermissions(CAPABILITY_PERMISSIONS.ruleSubmit)
  submit(@Param("ruleId", new ParseUUIDPipe()) ruleId: string, @Body() body: CapabilityRuleTransitionDto, @Req() request: AuthenticatedRequest) {
    return this.governance.submit(ruleId, request.authentication.userId, body.reason);
  }

  @Post(":ruleId/approve")
  @RequirePermissions(CAPABILITY_PERMISSIONS.ruleApprove)
  approve(@Param("ruleId", new ParseUUIDPipe()) ruleId: string, @Body() body: CapabilityRuleTransitionDto, @Req() request: AuthenticatedRequest) {
    return this.governance.approve(ruleId, request.authentication.userId, body.reason);
  }

  @Post(":ruleId/publish")
  @RequirePermissions(CAPABILITY_PERMISSIONS.rulePublish)
  publish(@Param("ruleId", new ParseUUIDPipe()) ruleId: string, @Body() body: CapabilityRuleTransitionDto, @Req() request: AuthenticatedRequest) {
    return this.governance.publish(ruleId, request.authentication.userId, body.reason);
  }
}
