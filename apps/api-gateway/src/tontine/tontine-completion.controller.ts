import { Body, Controller, Get, Header, Param, Post, Query, Req } from "@nestjs/common";
import { IsIn, IsString, Length, Matches } from "class-validator";
import {
  RequireAuthenticated,
  RequireMfa,
  RequirePermissions,
} from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { TONTINE_PERMISSIONS } from "./permissions.js";
import { TontineCompletionService } from "./tontine-completion.service.js";
class ContextDto {
  @Matches(/^[A-Z]{2}$/) countryCode!: string;
  @Matches(/^[A-Za-z][A-Za-z0-9_-]{0,29}$/) environment!: string;
}
class CompleteDto extends ContextDto {
  @IsString() @Length(3, 500) note!: string;
}
class ConfigureDto extends CompleteDto {
  @IsIn(["MANUAL", "AUTOMATIC"]) mode!: "MANUAL" | "AUTOMATIC";
}
@Controller("v1/tontines")
@RequireAuthenticated()
@RequireMfa()
export class TontineCompletionController {
  constructor(private readonly completion: TontineCompletionService) {}
  @Get(":reference/completion")
  @RequirePermissions(TONTINE_PERMISSIONS.completionExecute)
  @Header("Cache-Control", "private, no-store")
  inspect(
    @Param("reference") reference: string,
    @Query() input: ContextDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.completion.inspect(request.authentication.userId, reference, input);
  }
  @Post(":reference/completion/configuration")
  @RequirePermissions(TONTINE_PERMISSIONS.completionConfigure)
  @Header("Cache-Control", "private, no-store")
  configure(
    @Param("reference") reference: string,
    @Body() input: ConfigureDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.completion.configure(
      request.authentication.userId,
      reference,
      input,
      input.mode,
      input.note,
    );
  }
  @Post(":reference/completion")
  @RequirePermissions(TONTINE_PERMISSIONS.completionExecute)
  @Header("Cache-Control", "private, no-store")
  complete(
    @Param("reference") reference: string,
    @Body() input: CompleteDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.completion.complete(
      request.authentication.userId,
      reference,
      input,
      "MANUAL",
      input.note,
    );
  }
}
