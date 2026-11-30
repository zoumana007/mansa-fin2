import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { IsBoolean } from "class-validator";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { LoyaltyService } from "./loyalty.service.js";

class JoinProgramDto {
  @IsBoolean() consented!: boolean;
}

@Controller("v1/loyalty")
@RequireAuthenticated()
export class LoyaltyController {
  constructor(private readonly loyalty: LoyaltyService) {}

  /** No creation endpoint: points can only be granted by a future verified, idempotent reward workflow. */
  @Get("me")
  getMine(@Req() request: AuthenticatedRequest) {
    return this.loyalty.getMine(request.authentication.userId);
  }

  @Get("programs")
  getPrograms(@Req() request: AuthenticatedRequest) {
    return this.loyalty.getAvailablePrograms(request.authentication.userId);
  }

  @Post("programs/:programId/join")
  join(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Body() input: JoinProgramDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loyalty.joinProgram(request.authentication.userId, programId, input.consented);
  }

  @Post("programs/:programId/leave")
  leave(
    @Param("programId", new ParseUUIDPipe()) programId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.loyalty.leaveProgram(request.authentication.userId, programId);
  }
}
