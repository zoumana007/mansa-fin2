import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from "@nestjs/common";
import {
  IsDateString,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { ClientSubscriptionService } from "./client-subscription.service.js";

class CreateClientSubscriptionDto {
  @IsString() @Length(1, 120) displayName!: string;
  @Matches(/^[A-Za-z]{3}$/) currencyCode!: string;
  @Matches(/^\d+$/) amount!: string;
  @IsIn(["MONTHLY", "ANNUAL", "CUSTOM_DAYS"]) frequency!: "MONTHLY" | "ANNUAL" | "CUSTOM_DAYS";
  @IsOptional() @IsInt() @Min(1) customFrequencyDays?: number;
  @IsOptional() @IsDateString({ strict: true }) nextBillingAt?: string;
  @IsOptional() @IsDateString({ strict: true }) trialEndsAt?: string | null;
  @IsOptional() @IsIn([0, 1, 3, 7, 14, 30]) reminderLeadDays?: number | null;
  @IsOptional() @IsString() @Length(1, 80) category?: string | null;
  @IsOptional() @IsString() @Length(1, 1000) note?: string;
  @IsOptional() @IsBoolean() isEssential?: boolean;
}

class UpdateClientSubscriptionStatusDto {
  @IsIn(["ACTIVE", "PAUSED"])
  status!: "ACTIVE" | "PAUSED";
}
class CreateClientSubscriptionRequestDto extends CreateClientSubscriptionDto {
  @IsOptional() @IsUUID("4") requestKey?: string;
}
class SaveClientSubscriptionBudgetDto {
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @Matches(/^[1-9]\d{0,18}$/) monthlyLimit!: string;
  @IsInt() @Min(1) @Max(100) warningPercent!: number;
  @IsBoolean() enabled!: boolean;
}
@Controller("v1/client-subscriptions")
@RequireAuthenticated()
export class ClientSubscriptionController {
  constructor(private readonly subscriptions: ClientSubscriptionService) {}
  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.subscriptions.list(request.authentication.userId);
  }

  @Get("page")
  listPage(
    @Req() request: AuthenticatedRequest,
    @Query("after", new ParseUUIDPipe({ optional: true })) after?: string,
  ) {
    return this.subscriptions.listPage(request.authentication.userId, after);
  }

  @Get("budgets")
  listBudgets(@Req() request: AuthenticatedRequest) {
    return this.subscriptions.listBudgets(request.authentication.userId);
  }

  @Post("budgets")
  saveBudget(@Req() request: AuthenticatedRequest, @Body() input: SaveClientSubscriptionBudgetDto) {
    return this.subscriptions.saveBudget(request.authentication.userId, input);
  }

  @Post()
  create(@Req() request: AuthenticatedRequest, @Body() input: CreateClientSubscriptionRequestDto) {
    return this.subscriptions.create(
      request.authentication.userId,
      input,
      input.requestKey ?? undefined,
    );
  }

  @Post(":id")
  replace(
    @Req() request: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: CreateClientSubscriptionDto,
  ) {
    return this.subscriptions.replace(request.authentication.userId, id, input);
  }

  @Post(":id/archive")
  archive(@Req() request: AuthenticatedRequest, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.subscriptions.archive(request.authentication.userId, id);
  }

  @Post(":id/status")
  setStatus(
    @Req() request: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body() input: UpdateClientSubscriptionStatusDto,
  ) {
    return this.subscriptions.setStatus(request.authentication.userId, id, input.status);
  }

  @Post(":id/transactions/:transactionId")
  linkTransaction(
    @Req() request: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
  ) {
    return this.subscriptions.linkTransaction(request.authentication.userId, id, transactionId);
  }

  @Get(":id/price-history")
  priceHistory(@Req() request: AuthenticatedRequest, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.subscriptions.listPriceChanges(request.authentication.userId, id);
  }

  @Get(":id/transactions")
  listTransactions(
    @Req() request: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
  ) {
    return this.subscriptions.listTransactions(request.authentication.userId, id);
  }

  @Post(":id/transactions/:transactionId/unlink")
  unlinkTransaction(
    @Req() request: AuthenticatedRequest,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
  ) {
    return this.subscriptions.unlinkTransaction(request.authentication.userId, id, transactionId);
  }
}
