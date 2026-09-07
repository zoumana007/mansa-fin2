import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from "@nestjs/common";
import { ApiCreatedResponse, ApiNoContentResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import { RequireMfa, RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  FinishPasskeyAuthenticationDto,
  FinishPasskeyRegistrationDto,
  RevokePasskeyDto,
} from "./dto/passkey.dto.js";
import { PasskeyService } from "./passkey.service.js";

@ApiTags("identity-passkeys")
@Controller("v1/identity/passkeys")
export class PasskeyController {
  constructor(private readonly passkeys: PasskeyService) {}

  @Get()
  @RequireSelfPermissions("identity.passkey.manage")
  @ApiOkResponse()
  list(@Req() request: AuthenticatedRequest) {
    return this.passkeys.list(request.authentication.userId);
  }

  @Post("registration/options")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireSelfPermissions("identity.passkey.manage")
  @ApiOkResponse()
  registrationOptions(@Req() request: AuthenticatedRequest) {
    return this.passkeys.createRegistrationOptions(request.authentication);
  }

  @Post("registration/verify")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireSelfPermissions("identity.passkey.manage")
  @ApiCreatedResponse()
  verifyRegistration(
    @Body() input: FinishPasskeyRegistrationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.passkeys.verifyRegistration(request.authentication, input);
  }

  @Post("authentication/options")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireSelfPermissions("identity.passkey.manage")
  @ApiOkResponse()
  authenticationOptions(@Req() request: AuthenticatedRequest) {
    return this.passkeys.createAuthenticationOptions(request.authentication);
  }

  @Post("authentication/verify")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireSelfPermissions("identity.passkey.manage")
  @ApiOkResponse()
  verifyAuthentication(
    @Body() input: FinishPasskeyAuthenticationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.passkeys.verifyAuthentication(request.authentication, input);
  }

  @Delete(":passkeyId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequireMfa()
  @RequireSelfPermissions("identity.passkey.manage")
  @ApiNoContentResponse()
  async revoke(
    @Param("passkeyId", new ParseUUIDPipe()) passkeyId: string,
    @Body() input: RevokePasskeyDto,
    @Req() request: AuthenticatedRequest,
  ): Promise<void> {
    await this.passkeys.revoke(passkeyId, input.reason, request.authentication.userId);
  }
}
