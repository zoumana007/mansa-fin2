import { Body, Controller, Get, Header, Param, Post, Req, StreamableFile } from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { IsIn, IsOptional, IsString, Length, Matches } from "class-validator";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { SubscriptionService } from "./subscription.service.js";
import { SubscriptionInvoicePdfService } from "./subscription-invoice-pdf.service.js";

class SubscribeDto {
  @IsString() @Length(4, 50) planPublicReference!: string;
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @IsString() @Length(2, 30) environment!: string;
  @Matches(/^[a-z]{2}(?:-[A-Z]{2})?$/) locale!: string;
  @IsOptional() @IsIn(["WALLET"]) paymentMethodType?: "WALLET";
  @IsOptional() @IsString() @Length(1, 150) paymentMethodReference?: string;
  @IsOptional() @IsString() @Length(3, 100) couponCode?: string;
}
class PlanChangeQuoteDto {
  @IsString() @Length(4, 50) replacementPlanPublicReference!: string;
  @IsIn(["NONE", "IMMEDIATE", "NEXT_RENEWAL"]) mode!: "NONE" | "IMMEDIATE" | "NEXT_RENEWAL";
}

@ApiTags("subscriptions")
@Controller("v1/subscriptions")
@RequireAuthenticated()
export class SubscriptionController {
  constructor(
    private readonly subscriptions: SubscriptionService,
    private readonly invoicePdf: SubscriptionInvoicePdfService,
  ) {}

  @Get("me")
  @ApiOkResponse()
  listMine(@Req() request: AuthenticatedRequest) {
    return this.subscriptions.listForSubscriber(request.authentication.userId);
  }

  @Post()
  subscribe(@Body() body: SubscribeDto, @Req() request: AuthenticatedRequest) {
    return this.subscriptions.subscribe(request.authentication.userId, body);
  }

  @Post("me/:publicReference/change-plan/quote")
  quotePlanChange(
    @Param("publicReference") reference: string,
    @Body() body: PlanChangeQuoteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.subscriptions.quotePlanChange(request.authentication.userId, reference, body);
  }

  @Post("me/:publicReference/change-plan")
  schedulePlanChange(
    @Param("publicReference") reference: string,
    @Body() body: PlanChangeQuoteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.subscriptions.schedulePlanChange(request.authentication.userId, reference, body);
  }

  @Post("me/:publicReference/pause")
  pause(@Param("publicReference") reference: string, @Req() request: AuthenticatedRequest) {
    return this.subscriptions.pause(request.authentication.userId, reference);
  }

  @Post("me/:publicReference/resume")
  resume(@Param("publicReference") reference: string, @Req() request: AuthenticatedRequest) {
    return this.subscriptions.resume(request.authentication.userId, reference);
  }

  @Post("me/:publicReference/cancel-at-period-end")
  cancelAtPeriodEnd(
    @Param("publicReference") reference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.subscriptions.cancelAtPeriodEnd(request.authentication.userId, reference);
  }

  @Get("me/:publicReference")
  @ApiOkResponse()
  getMine(@Param("publicReference") publicReference: string, @Req() request: AuthenticatedRequest) {
    return this.subscriptions.getForSubscriber(request.authentication.userId, publicReference);
  }

  @Get("invoices/:publicReference")
  @ApiOkResponse()
  getInvoice(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.subscriptions.getInvoiceForSubscriber(
      request.authentication.userId,
      publicReference,
    );
  }

  @Get("invoices/:publicReference/pdf")
  @Header("Content-Type", "application/pdf")
  @Header("Content-Disposition", "inline")
  @Header("Cache-Control", "private, no-store")
  async getInvoicePdf(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const pdf = await this.invoicePdf.renderForSubscriber(
      request.authentication.userId,
      publicReference,
    );
    return new StreamableFile(pdf, {
      type: "application/pdf",
      disposition: "inline",
      length: pdf.length,
    });
  }
}
