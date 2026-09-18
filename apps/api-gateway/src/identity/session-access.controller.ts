import { Controller, Delete, Get, Param, ParseUUIDPipe, Req } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";

import { RequireAuthenticated, RequireMfa } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { SessionAccessService } from "./session-access.service.js";

@ApiTags("identity-access")
@Controller("v1/identity/access")
export class SessionAccessController {
  constructor(private readonly access: SessionAccessService) {}

  @Get("me")
  @RequireAuthenticated()
  @ApiOkResponse()
  getSelf(@Req() request: AuthenticatedRequest) {
    return this.access.getSelf(request.authentication);
  }

  @Get("sessions")
  @RequireAuthenticated()
  listSessions(@Req() request: AuthenticatedRequest) {
    return this.access.listSessions(request.authentication);
  }

  @Delete("sessions/:sessionId")
  @RequireAuthenticated()
  @RequireMfa()
  revokeSession(
    @Param("sessionId", new ParseUUIDPipe()) sessionId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.access.revokeSession(sessionId, request.authentication);
  }

  @Delete("sessions")
  @RequireAuthenticated()
  @RequireMfa()
  revokeAllSessions(@Req() request: AuthenticatedRequest) {
    return this.access.revokeAllSessions(request.authentication);
  }
}
