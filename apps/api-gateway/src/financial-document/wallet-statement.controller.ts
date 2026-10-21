import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
} from "@nestjs/common";
import {
  IsDefined,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Min,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";
import { ResolveStatementPeriodDto } from "./wallet-statement-period.controller.js";
import { RequireMfa, RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { WalletStatementService } from "./wallet-statement.service.js";
import { WalletStatementArchiveService } from "./wallet-statement-archive.service.js";

export class StatementCalendarOptionsDto {
  @IsInt() @Min(1) expectedVersion!: number;
  @IsDefined()
  @ValidateNested()
  @Type(() => ResolveStatementPeriodDto)
  period!: ResolveStatementPeriodDto;
}
export class CreateWalletStatementDto {
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) periodStart!: string;
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/) periodEnd!: string;
  @IsUUID("4") requestKey!: string;
  @IsOptional()
  @ValidateNested()
  @Type(() => StatementCalendarOptionsDto)
  calendar?: StatementCalendarOptionsDto;
}
@Controller("v1/financial-documents/me")
@RequireMfa()
export class WalletStatementController {
  constructor(
    private readonly statements: WalletStatementService,
    private readonly archives: WalletStatementArchiveService,
  ) {}
  @Post("wallet-statements/:reference/archive")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireSelfPermissions("statement.generate.self", "statement.export.self")
  archive(@Param("reference") reference: string, @Req() request: AuthenticatedRequest) {
    return this.archives.archive(request.authentication.userId, reference);
  }
  @Post("wallets/:walletId/statements")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireSelfPermissions("statement.generate.self")
  request(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Body() input: CreateWalletStatementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.statements.request(request.authentication.userId, walletId, input);
  }
  @Get("wallet-statements/:reference")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireSelfPermissions("statement.read.self")
  read(@Param("reference") reference: string, @Req() request: AuthenticatedRequest) {
    return this.statements.read(request.authentication.userId, reference);
  }
  @Post("wallets/:walletId/statements/abandon")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireSelfPermissions("statement.generate.self")
  abandon(
    @Param("walletId", new ParseUUIDPipe()) walletId: string,
    @Body() input: CreateWalletStatementDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.statements.abandon(request.authentication.userId, walletId, input);
  }
  @Get("wallet-statements/:reference/csv")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireSelfPermissions("statement.export.self")
  async csv(@Param("reference") reference: string, @Req() request: AuthenticatedRequest) {
    const result = await this.statements.csv(request.authentication.userId, reference);
    return new StreamableFile(result.bytes, {
      type: "text/csv; charset=utf-8",
      disposition: `attachment; filename="${result.fileName}"`,
    });
  }
  @Get("wallet-statements/:reference/pdf")
  @Header("Cache-Control", "private, no-store")
  @Header("X-Content-Type-Options", "nosniff")
  @RequireSelfPermissions("statement.export.self")
  async pdf(@Param("reference") reference: string, @Req() request: AuthenticatedRequest) {
    const result = await this.archives.pdf(request.authentication.userId, reference);
    return new StreamableFile(result.bytes, {
      type: "application/pdf",
      disposition: `attachment; filename="${result.fileName}"`,
    });
  }
}
