import { Controller, Get, Req } from "@nestjs/common";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { ServicesService } from "./services.service.js";

@Controller("v1/services")
@RequireAuthenticated()
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  @Get("runtime")
  getRuntime(@Req() request: AuthenticatedRequest) {
    return this.services.getRuntime(request.authentication.userId);
  }
}
