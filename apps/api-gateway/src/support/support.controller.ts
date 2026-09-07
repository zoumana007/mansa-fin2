import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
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

@ApiTags("support")
@Controller("v1/support/tickets")
export class SupportController {
  constructor(private readonly support: SupportService) {}
  @Get("operations")
  @RequireMfa()
  @RequirePermissions(SUPPORT_PERMISSIONS.operatorRead)
  @ApiOkResponse()
  listOperations() {
    return this.support.listOperations();
  }
  @Get("operations/:ticketId")
  @RequireMfa()
  @RequirePermissions(SUPPORT_PERMISSIONS.operatorRead)
  @ApiOkResponse()
  getOperation(@Param("ticketId", new ParseUUIDPipe()) ticketId: string) {
    return this.support.getOperation(ticketId);
  }
  @Post("operations/:ticketId/messages")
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
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfCreate)
  @ApiCreatedResponse()
  createSelf(@Body() input: CreateSupportTicketDto, @Req() request: AuthenticatedRequest) {
    return this.support.createSelf(input, request.authentication.userId);
  }
  @Get("me")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  listSelf(@Req() request: AuthenticatedRequest) {
    return this.support.listSelf(request.authentication.userId);
  }
  @Get("me/:ticketId")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfRead)
  @ApiOkResponse()
  getSelf(
    @Param("ticketId", new ParseUUIDPipe()) ticketId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.support.getSelf(ticketId, request.authentication.userId);
  }
  @Post("me/:ticketId/messages")
  @RequireSelfPermissions(SUPPORT_PERMISSIONS.selfReply)
  @ApiCreatedResponse()
  addSelfMessage(
    @Param("ticketId", new ParseUUIDPipe()) ticketId: string,
    @Body() input: AddSupportMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.support.addSelfMessage(ticketId, input, request.authentication.userId);
  }
}
