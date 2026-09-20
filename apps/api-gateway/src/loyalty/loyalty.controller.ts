import { Controller, Get, Req } from "@nestjs/common";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { LoyaltyService } from "./loyalty.service.js";

@Controller("v1/loyalty")
@RequireAuthenticated()
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  /** No creation endpoint: points can only be granted by a future verified, idempotent reward workflow. */
  @Get("me")
  getMine(@Req() request: AuthenticatedRequest) {
    return this.loyalty.getMine(request.authentication.userId);
  }
}
