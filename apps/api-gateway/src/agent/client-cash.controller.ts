import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";

import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { ClientCashService } from "./client-cash.service.js";
import { ClientCashFeeQuoteDto } from "./dto/client-cash.dto.js";

@ApiTags("client-cash")
@Controller("v1/client/cash")
export class ClientCashController {
  constructor(private readonly cash: ClientCashService) {}

  @Get("wallets/:walletId/agents")
  @ApiOkResponse()
  listAgents(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.cash.listVisibleAgents(request.authentication.userId, walletId);
  }

  @Post("fee-quotes")
  @ApiCreatedResponse()
  quoteFee(@Body() input: ClientCashFeeQuoteDto, @Req() request: AuthenticatedRequest) {
    return this.cash.quoteFee(request.authentication.userId, input);
  }
}
