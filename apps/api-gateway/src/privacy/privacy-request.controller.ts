import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";

import { RequireAuthenticated, RequireMfa } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { CancelPrivacyRequestDto, CreatePrivacyRequestDto } from "./dto/privacy-request.dto.js";
import { PrivacyRequestService } from "./privacy-request.service.js";

@ApiTags("privacy")
@Controller("v1/privacy/requests/me")
export class PrivacyRequestController {
  constructor(private readonly requests: PrivacyRequestService) {}

  @Post()
  @RequireAuthenticated()
  @RequireMfa()
  @ApiCreatedResponse()
  createSelf(@Body() input: CreatePrivacyRequestDto, @Req() request: AuthenticatedRequest) {
    return this.requests.createSelf(request.authentication.userId, input);
  }

  @Get()
  @RequireAuthenticated()
  @ApiOkResponse()
  listSelf(@Req() request: AuthenticatedRequest) {
    return this.requests.listSelf(request.authentication.userId);
  }

  @Get(":requestId")
  @RequireAuthenticated()
  @ApiOkResponse()
  getSelf(
    @Param("requestId", new ParseUUIDPipe()) requestId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requests.getSelf(request.authentication.userId, requestId);
  }

  @Post(":requestId/cancel")
  @RequireAuthenticated()
  @RequireMfa()
  @ApiOkResponse()
  cancelSelf(
    @Param("requestId", new ParseUUIDPipe()) requestId: string,
    @Body() input: CancelPrivacyRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requests.cancelSelf(
      request.authentication.userId,
      requestId,
      input.expectedVersion,
    );
  }
}
