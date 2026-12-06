import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import {
  RequireMfa,
  RequirePermissions,
  RequireSelfPermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { AddSupportMessageDto, CreateSupportTicketDto } from "./dto/support.dto.js";
import { SUPPORT_PERMISSIONS } from "./permissions.js";
import { SupportService } from "./support.service.js";

function requestKey(value: string | undefined) {
  if (value !== undefined && (typeof value !== "string" || !/^[a-zA-Z0-9_-]{16,80}$/.test(value))) {
    throw new BadRequestException("Invalid idempotency key");
  }
  return value;
}

@ApiTags("support")
@Controller("v1/support/tickets")
export class SupportController {
  constructor(private readonly support: SupportService) {}
  @Get("operations")
  @Header("Cache-Control", "private, no-store")
  @RequireMfa()
  @RequirePermissions(SUPPORT_PERMISSIONS.operatorRead)
  @ApiOkResponse()
  listOperations(@Query("reference") reference?: unknown) {
    return this.support.listOperations(reference);
  }
  @Get("operations/:ticketId")
  @Header("Cache-Control", "private, no-store")
  @RequireMfa()
  @RequirePermissions(SUPPORT_PERMISSIONS.operatorRead)
  @ApiOkResponse()
  getOperation(@Param("ticketId", new ParseUUIDPipe()) ticketId: string) {
    return this.support.getOperation(ticketId);
  }
  @Post("operations/:ticketId/messages")
  @Header("Cache-Control", "private, no-store")
  @RequireMfa()
  @RequirePermissions(SUPPORT_PERMISSIONS.operatorReply)
  @ApiCreatedResponse()
  replyOperation(
    @Param("ticketId", new ParseUUIDPipe()) ticketId: string,
    @Body() input: AddSupportMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.support.replyOperation(ticketId, input, request.authentication.userId);
  }
  @Post("me")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  createSelf(
    @Body() input: CreateSupportTicketDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    const id = requestKey(key);
    return id === undefined
      ? this.support.createSelf(input, request.authentication.userId)
      : this.support.createSelfIdempotent(input, request.authentication.userId, id);
  }
  @Post("me/scheduled-runs/:runId")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfCreate)
  openScheduledRun(
    @Param("runId", new ParseUUIDPipe()) runId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.support.openScheduledRun(runId, request.authentication.userId);
  }
  @Get("me")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  listSelf(@Req() request: AuthenticatedRequest) {
    return this.support.listSelf(request.authentication.userId);
  }
  @Get("me/:ticketId")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getSelf(
    @Param("ticketId", new ParseUUIDPipe()) ticketId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.support.getSelf(ticketId, request.authentication.userId);
  }
  @Post("me/:ticketId/messages")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfReply)
  @ApiCreatedResponse()
  addSelfMessage(
    @Param("ticketId", new ParseUUIDPipe()) ticketId: string,
    @Body() input: AddSupportMessageDto,
    @Req() request: AuthenticatedRequest,
    @Headers("idempotency-key") key?: string,
  ) {
    return this.support.addSelfMessage(
      ticketId,
      input,
      request.authentication.userId,
      requestKey(key),
    );
  }
}
