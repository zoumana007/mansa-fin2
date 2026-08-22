import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  CancelPaymentRequestDto,
  CreatePaymentRequestDto,
  PaymentRequestQueryDto,
} from "./dto/payment-request.dto.js";
import { PayEnvironmentQueryDto } from "./dto/pay-access.dto.js";
import { PAY_PERMISSIONS } from "./permissions.js";
import { PaymentRequestService } from "./payment-request.service.js";

@Controller("v1/pay/organizations/:organizationId/payment-requests")
export class PaymentRequestController {
  constructor(private readonly requests: PaymentRequestService) {}

  @Post()
  @RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestCreate)
  create(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: CreatePaymentRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requests.create(
      organizationId,
      query.environment,
      input,
      request.authentication.userId,
    );
  }

  @Get()
  @RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestRead)
  list(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Query() query: PaymentRequestQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requests.listSelf(
      organizationId,
      query.environment,
      query.operatorSessionId,
      request.authentication.userId,
    );
  }

  @Get(":id")
  @RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestRead)
  get(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query() query: PaymentRequestQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requests.getSelf(
      id,
      organizationId,
      query.environment,
      query.operatorSessionId,
      request.authentication.userId,
    );
  }

  @Post(":id/cancel")
  @RequireSelfPermissions(PAY_PERMISSIONS.paymentRequestCancel)
  cancel(
    @Param("organizationId", new ParseUUIDPipe()) organizationId: string,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Query() query: PayEnvironmentQueryDto,
    @Body() input: CancelPaymentRequestDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.requests.cancel(
      id,
      organizationId,
      query.environment,
      input.operatorSessionId,
      input.reason,
      request.authentication.userId,
    );
  }
}
