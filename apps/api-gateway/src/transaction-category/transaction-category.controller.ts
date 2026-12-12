import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import { IsIn, IsString, Length } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TransactionCategoryService } from "./transaction-category.service.js";
class SetCategoryDto {
  @IsString() @Length(1, 80) category!: string;
}
class DecideSubscriptionCandidateDto {
  @IsIn(["CONFIRMED", "IGNORED"])
  decision!: "CONFIRMED" | "IGNORED";
}
@Controller("v1/transaction-categories")
@RequireAuthenticated()
export class TransactionCategoryController {
  constructor(private readonly categories: TransactionCategoryService) {}
  @Get() list(@Req() request: AuthenticatedRequest) {
    return this.categories.list(request.authentication.userId);
  }
  @Get("summary") summary(@Req() request: AuthenticatedRequest) {
    return this.categories.summary(request.authentication.userId);
  }
  @Get("summary/home")
  @Header("Cache-Control", "private, no-store")
  homeAnalysis(@Req() request: AuthenticatedRequest) {
    return this.categories.homeAnalysis(request.authentication.userId);
  }
  @Get("summary/home/countries")
  @Header("Cache-Control", "private, no-store")
  homeSpendingCountries(
    @Req() request: AuthenticatedRequest,
    @Query("days") days?: string,
    @Query("kind") kind?: string,
  ) {
    return this.categories.homeSpendingCountries(
      request.authentication.userId,
      undefined,
      days,
      kind,
    );
  }
  @Get("summary/home/countries/:countryCode/payments")
  @Header("Cache-Control", "private, no-store")
  homeCountryPayments(
    @Param("countryCode") countryCode: string,
    @Req() request: AuthenticatedRequest,
    @Query("days") days?: string,
    @Query("page") page?: string,
    @Query("currency") currency?: string,
    @Query("kind") kind?: string,
  ) {
    return this.categories.homeCountryPayments(
      request.authentication.userId,
      countryCode,
      undefined,
      days,
      page,
      currency,
      kind,
    );
  }
  @Get("summary/periods") periodComparison(@Req() request: AuthenticatedRequest) {
    return this.categories.periodComparison(request.authentication.userId);
  }
  @Get("summary/merchants") merchantSummary(@Req() request: AuthenticatedRequest) {
    return this.categories.merchantSummary(request.authentication.userId);
  }
  @Get("summary/subscriptions") subscriptionCandidates(@Req() request: AuthenticatedRequest) {
    return this.categories.subscriptionCandidates(request.authentication.userId);
  }
  @Get("summary/subscriptions/overview") subscriptionOverview(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.categories.subscriptionOverview(request.authentication.userId);
  }
  @Get("summary/subscriptions/price-changes") subscriptionPriceChanges(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.categories.subscriptionPriceChanges(request.authentication.userId);
  }
  @Get("summary/unusual") unusualMerchantSpending(@Req() request: AuthenticatedRequest) {
    return this.categories.unusualMerchantSpending(request.authentication.userId);
  }
  @Post("summary/subscriptions/:merchantId/:currencyCode/decision")
  decideSubscriptionCandidate(
    @Param("merchantId", new ParseUUIDPipe()) merchantId: string,
    @Param("currencyCode") currencyCode: string,
    @Body() input: DecideSubscriptionCandidateDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.categories.decideSubscriptionCandidate(
      request.authentication.userId,
      merchantId,
      currencyCode,
      input.decision,
    );
  }
  @Post(":transactionId") set(
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Body() input: SetCategoryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.categories.set(request.authentication.userId, transactionId, input.category);
  }
}
