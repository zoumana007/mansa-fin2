import { Body, Controller, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { IsString, Length } from "class-validator";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { CapabilityGovernanceService } from "./capability-governance.service.js";
import { CAPABILITY_PERMISSIONS } from "./permissions.js";

class CapabilityRuleTransitionDto {
  @IsString() @Length(3, 500) reason!: string;
}

@Controller("v1/admin/capability-rules")
@RequireMfa()
export class CapabilityGovernanceController {
  constructor(private readonly governance: CapabilityGovernanceService) {}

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
