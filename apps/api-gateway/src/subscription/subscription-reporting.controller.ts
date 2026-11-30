import { Controller, Get } from "@nestjs/common";

import { RequireMfa, RequirePermissions } from "../security/access.decorators.js";
import { SUBSCRIPTION_PERMISSIONS } from "./permissions.js";
import { SubscriptionReportingService } from "./subscription-reporting.service.js";

@Controller("v1/admin/subscriptions/reporting")
@RequireMfa()
export class SubscriptionReportingController {
  constructor(private readonly reporting: SubscriptionReportingService) {}

  @Get("summary")
  @RequirePermissions(SUBSCRIPTION_PERMISSIONS.reportRead)
  summary() {
    return this.reporting.summary();
  }
}
