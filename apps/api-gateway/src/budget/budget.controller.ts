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
import {
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { BudgetService } from "./budget.service.js";
class CreateBudgetDto {
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsString()
  @Length(8, 100)
  idempotencyKey?: string;
  @IsString() @Length(1, 120) title!: string;
  @Matches(/^(CATEGORY|PERIOD|MERCHANT|CARD|PROJECT|GROUP|COUNTRY)$/) scope!:
    "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY";
  @IsOptional() @IsString() @Length(1, 160) scopeValue?: string;
  @IsUUID() walletId!: string;
  @Matches(/^[A-Z]{3}$/) currencyCode!: string;
  @Matches(/^\d+$/) limitAmount!: string;
  @IsISO8601() periodStart!: string;
  @IsISO8601() periodEnd!: string;
  @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string;
}
class UpdateBudgetStatusDto {
  @Matches(/^(ACTIVE|PAUSED|ARCHIVED)$/) status!: "ACTIVE" | "PAUSED" | "ARCHIVED";
}
class BudgetSourceQueryDto {
  @IsOptional() @IsUUID() after?: string;
}
@Controller("v1/budgets")
@RequireAuthenticated()
export class BudgetController {
  constructor(private readonly budgets: BudgetService) {}
  @Get() @Header("Cache-Control", "private, no-store") list(@Req() request: AuthenticatedRequest) {
    return this.budgets.list(request.authentication.userId);
  }
  @Get("usage") @Header("Cache-Control", "private, no-store") usage(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.usage(request.authentication.userId);
  }
  @Get("merchants/:walletId") @Header("Cache-Control", "private, no-store") merchants(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Query() query: BudgetSourceQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.merchants(request.authentication.userId, walletId, query.after);
  }
  @Post() create(@Body() input: CreateBudgetDto, @Req() request: AuthenticatedRequest) {
    return this.budgets.create(request.authentication.userId, input);
  }
  @Get("groups/:walletId") @Header("Cache-Control", "private, no-store") groups(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Query() query: BudgetSourceQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.groups(request.authentication.userId, walletId, query.after);
  }
  @Post(":budgetId/status") updateStatus(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Body() input: UpdateBudgetStatusDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.updateStatus(request.authentication.userId, budgetId, input.status);
  }
}
