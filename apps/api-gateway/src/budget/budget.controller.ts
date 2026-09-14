import { Body, Controller, Get, Post, Req } from "@nestjs/common";
import { IsISO8601, IsOptional, IsString, Length, Matches } from "class-validator";
import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { BudgetService } from "./budget.service.js";
class CreateBudgetDto { @IsString() @Length(1, 120) title!: string; @Matches(/^(CATEGORY|PERIOD|MERCHANT|CARD|PROJECT|GROUP|COUNTRY)$/) scope!: "CATEGORY" | "PERIOD" | "MERCHANT" | "CARD" | "PROJECT" | "GROUP" | "COUNTRY"; @IsOptional() @IsString() @Length(1, 160) scopeValue?: string; @Matches(/^[A-Z]{3}$/) currencyCode!: string; @Matches(/^\d+$/) limitAmount!: string; @IsISO8601() periodStart!: string; @IsISO8601() periodEnd!: string; @IsOptional() @Matches(/^[A-Z]{2}$/) countryCode?: string; }
@Controller("v1/budgets") @RequireAuthenticated()
export class BudgetController { constructor(private readonly budgets: BudgetService) {} @Get() list(@Req() request: AuthenticatedRequest) { return this.budgets.list(request.authentication.userId); } @Post() create(@Body() input: CreateBudgetDto, @Req() request: AuthenticatedRequest) { return this.budgets.create(request.authentication.userId, input); } }
