import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";

import { RequireAuthenticated, RequireMfa } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { ClientCashService } from "./client-cash.service.js";
import {
  ClientCashFeeQuoteDto,
  ClientCashDisputeDto,
  ClientCashWithdrawalAuthorizationDto,
} from "./dto/client-cash.dto.js";

@ApiTags("client-cash")
@Controller("v1/client/cash")
@RequireAuthenticated()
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

  @Post("withdrawal-authorizations")
  @RequireMfa()
  @ApiCreatedResponse()
  authorizeWithdrawal(
    @Body() input: ClientCashWithdrawalAuthorizationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.cash.authorizeWithdrawal(request.authentication.userId, input);
  }

  @Post("withdrawal-authorizations/:authorizationId/cancel")
  @RequireMfa()
  @ApiOkResponse()
  cancelWithdrawalAuthorization(
    @Param("authorizationId", new ParseUUIDPipe()) authorizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.cash.cancelWithdrawalAuthorization(request.authentication.userId, authorizationId);
  }

  @Get("withdrawal-authorizations")
  @ApiOkResponse()
  listWithdrawalAuthorizations(@Req() request: AuthenticatedRequest) {
    return this.cash.listWithdrawalAuthorizations(request.authentication.userId);
  }

  @Get("withdrawal-authorizations/:authorizationId")
  @ApiOkResponse()
  getWithdrawalAuthorization(
    @Param("authorizationId", new ParseUUIDPipe()) authorizationId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.cash.getWithdrawalAuthorization(request.authentication.userId, authorizationId);
  }

  @Get("transactions")
  @ApiOkResponse()
  listTransactions(@Req() request: AuthenticatedRequest) {
    return this.cash.listTransactions(request.authentication.userId);
  }

  @Post("transactions/:transactionId/disputes")
  @RequireMfa()
  @ApiCreatedResponse()
  openDispute(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Body() input: ClientCashDisputeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.cash.openDispute(request.authentication.userId, transactionId, input);
  }

  @Get("receipts")
  @ApiOkResponse()
  listReceipts(@Req() request: AuthenticatedRequest) {
    return this.cash.listReceipts(request.authentication.userId);
  }

  @Get("receipts/:receiptId")
  @ApiOkResponse()
  getReceipt(
    @Param("receiptId", new ParseUUIDPipe()) receiptId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.cash.getReceipt(request.authentication.userId, receiptId);
  }
}
