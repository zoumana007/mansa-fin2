import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
} from "@nestjs/common";
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import {
  RequireMfa,
  RequirePermissions,
  RequireSelfPermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { STATEMENT_PERIOD_TYPES } from "./wallet-statement-calendar.js";
import { WalletStatementPeriodService } from "./wallet-statement-period.service.js";

export class ResolveStatementPeriodDto {
  @IsIn(STATEMENT_PERIOD_TYPES) type!: (typeof STATEMENT_PERIOD_TYPES)[number];
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) anchorDate?: string;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) startDate?: string;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate?: string;
}
export class ConfigureStatementTimeZoneDto {
  @IsString() @MaxLength(100) timeZone!: string;
  @IsInt() @Min(1) expectedVersion!: number;
  @IsString() @MinLength(3) @MaxLength(500) reason!: string;
}
@Controller("v1/financial-documents")
@RequireMfa()
export class WalletStatementPeriodController {
  constructor(private readonly periods: WalletStatementPeriodService) {}
  @Get("wallets/:walletId/statement-time-zone")
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions("statement.period.manage")
  get(@Param("walletId", new ParseUUIDPipe()) walletId: string) {
    return this.periods.get(walletId);
  }
  @Post("me/wallets/:walletId/statement-periods/resolve")
  @Header("Cache-Control", "private, no-store")
  @RequireSelfPermissions("statement.generate.self")
  resolve(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Body() input: ResolveStatementPeriodDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.periods.resolve(request.authentication.userId, walletId, input);
  }
  @Patch("wallets/:walletId/statement-time-zone")
  @Header("Cache-Control", "private, no-store")
  @RequirePermissions("statement.period.manage")
  configure(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Body() input: ConfigureStatementTimeZoneDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.periods.configure(request.authentication.userId, walletId, input);
  }
}
