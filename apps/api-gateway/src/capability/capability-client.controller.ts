import { Controller, Get, Param, Req } from "@nestjs/common";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { CapabilityDecisionService } from "./capability-decision.service.js";

@Controller("v1/capabilities")
@RequireAuthenticated()
export class CapabilityClientController {
  constructor(private readonly decisions: CapabilityDecisionService) {}

  @Get(":capabilityKey")
  evaluate(@Param("capabilityKey") capabilityKey: string, @Req() request: AuthenticatedRequest) {
    return this.decisions.evaluateForClient(request.authentication.userId, capabilityKey);
  }
}
