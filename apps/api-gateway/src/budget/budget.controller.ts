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
  StreamableFile,
} from "@nestjs/common";
import {
  IsISO8601,
  IsBoolean,
  IsArray,
  ArrayMaxSize,
  ArrayUnique,
  IsInt,
  Min,
  Max,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateIf,
} from "class-validator";
import {
  RequireAuthenticated,
  RequireMfa,
  RequireSelfPermissions,
} from "../security/access.decorators.js";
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
class BudgetExpensesQueryDto extends BudgetSourceQueryDto {
  @IsOptional() @Matches(/^(0|[1-9]\d{0,9})$/) revision?: string;
}
class BudgetProjectTransactionDto {
  @IsBoolean() selected!: boolean;
}
class BudgetAlertPreferencesDto {
  @IsInt() @Min(0) @Max(2147483647) expectedRevision!: number;
  @IsArray()
  @ArrayMaxSize(100)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(100, { each: true })
  thresholds!: number[];
  @IsBoolean() exceeded!: boolean;
}
class BudgetSettingsDto {
  @IsInt() @Min(0) @Max(2147483647) expectedRevision!: number;
  @IsString() @Length(1, 120) title!: string;
  @Matches(/^[1-9]\d{0,18}$/) limitAmount!: string;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsISO8601()
  periodStart?: string;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @IsISO8601()
  periodEnd?: string;
  @ValidateIf((_object, value: unknown) => value !== undefined)
  @Matches(/^(CATEGORY|PERIOD|MERCHANT|GROUP|PROJECT)$/)
  scope?: "CATEGORY" | "PERIOD" | "MERCHANT" | "GROUP" | "PROJECT";
  @ValidateIf((_object, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @Length(1, 160)
  scopeValue?: string | null;
}
@Controller("v1/budgets")
@RequireAuthenticated()
export class BudgetController {
  constructor(private readonly budgets: BudgetService) {}
  @Get("access") @Header("Cache-Control", "private, no-store") access(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.access(request.authentication.userId);
  }
  @Get(":budgetId/expenses") @Header("Cache-Control", "private, no-store") expenses(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Query() query: BudgetExpensesQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.expenseTransactions(
      request.authentication.userId,
      budgetId,
      query.after,
      query.revision,
    );
  }
  @Get(":budgetId/forecast") @Header("Cache-Control", "private, no-store") forecast(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.forecast(request.authentication.userId, budgetId);
  }
  @Get(":budgetId/comparison") @Header("Cache-Control", "private, no-store") comparison(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.comparison(request.authentication.userId, budgetId);
  }
  @Get(":budgetId/history") @Header("Cache-Control", "private, no-store") history(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Query() query: BudgetSourceQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.history(request.authentication.userId, budgetId, query.after);
  }
  @Get(":budgetId/csv")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireMfa()
  @RequireSelfPermissions("budget.export.self")
  async csv(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const result = await this.budgets.csv(request.authentication.userId, budgetId);
    return new StreamableFile(result.bytes, {
      type: "text/csv; charset=utf-8",
      disposition: `attachment; filename="${result.fileName}"`,
    });
  }
  @Get(":budgetId/pdf")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireMfa()
  @RequireSelfPermissions("budget.export.self")
  async pdf(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    const result = await this.budgets.pdf(request.authentication.userId, budgetId);
    return new StreamableFile(result.bytes, {
      type: "application/pdf",
      disposition: `attachment; filename="${result.fileName}"`,
    });
  }
  @Get(":budgetId/settings") @Header("Cache-Control", "private, no-store") settings(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.settings(request.authentication.userId, budgetId);
  }
  @Post(":budgetId/settings") @Header("Cache-Control", "private, no-store") updateSettings(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Body() input: BudgetSettingsDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.updateSettings(request.authentication.userId, budgetId, input);
  }
  @Get(":budgetId/alerts") @Header("Cache-Control", "private, no-store") alerts(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.alertPreferences(request.authentication.userId, budgetId);
  }
  @Post(":budgetId/alerts") @Header("Cache-Control", "private, no-store") updateAlerts(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Body() input: BudgetAlertPreferencesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.updateAlertPreferences(request.authentication.userId, budgetId, input);
  }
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
  @Get("projects/:walletId") @Header("Cache-Control", "private, no-store") projects(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Query() query: BudgetSourceQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.projects(request.authentication.userId, walletId, query.after);
  }
  @Get(":budgetId/project-transactions")
  @Header("Cache-Control", "private, no-store")
  projectTransactions(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Query() query: BudgetSourceQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.projectTransactions(request.authentication.userId, budgetId, query.after);
  }
  @Post(":budgetId/project-transactions/:transactionId") projectTransaction(
    @Param("budgetId", new ParseUUIDPipe()) budgetId: string,
    @Param("transactionId", new ParseUUIDPipe()) transactionId: string,
    @Body() input: BudgetProjectTransactionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.budgets.setProjectTransaction(
      request.authentication.userId,
      budgetId,
      transactionId,
      input.selected,
    );
  }
}
