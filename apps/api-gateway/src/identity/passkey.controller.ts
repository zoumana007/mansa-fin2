import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import { RequireSelfPermissions } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { FinishPasskeyRegistrationDto } from "./dto/passkey.dto.js";
import { PasskeyService } from "./passkey.service.js";

@ApiTags("identity-passkeys")
@Controller("v1/identity/passkeys")
export class PasskeyController {
  constructor(private readonly passkeys: PasskeyService) {}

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
}
