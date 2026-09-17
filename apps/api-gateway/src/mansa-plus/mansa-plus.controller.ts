import { Controller, Get, Req } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { MansaPlusService } from "./mansa-plus.service.js";

@ApiTags("mansa-plus")
@Controller("v1/mansa-plus")
@RequireAuthenticated()
export class MansaPlusController {
  constructor(private readonly mansaPlus: MansaPlusService) {}

  @Get("runtime")
  @ApiOkResponse()
  getRuntime(@Req() request: AuthenticatedRequest) {
    return this.mansaPlus.getRuntime(request.authentication.userId);
  }
}
