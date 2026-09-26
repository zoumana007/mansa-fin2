import { Controller, Get, Param, Req } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { SubscriptionService } from "./subscription.service.js";

@ApiTags("subscriptions")
@Controller("v1/subscriptions")
@RequireAuthenticated()
export class SubscriptionController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Get("me")
  @ApiOkResponse()
  listMine(@Req() request: AuthenticatedRequest) {
    return this.subscriptions.listForSubscriber(request.authentication.userId);
  }

  @Get("me/:publicReference")
  @ApiOkResponse()
  getMine(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.subscriptions.getForSubscriber(request.authentication.userId, publicReference);
  }
}
