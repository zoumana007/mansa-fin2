import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import { AuthService } from "./auth.service.js";
import {
  CompletePasswordRecoveryDto,
  LoginDto,
  LogoutDto,
  RefreshDto,
  RegisterDto,
  StartPasswordRecoveryDto,
  VerifyPasswordRecoveryDto,
} from "./dto/auth.dto.js";
import { Public } from "../security/access.decorators.js";

@ApiTags("identity")
@Public()
@Controller("v1/auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiCreatedResponse()
  register(@Body() input: RegisterDto) {
    return this.auth.register(input);
  }

  @Post("login")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse()
  login(@Body() input: LoginDto) {
    return this.auth.login(input);
  }

  @Post("password-recovery")
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  startPasswordRecovery(@Body() input: StartPasswordRecoveryDto) {
    return this.auth.startPasswordRecovery(input.email);
  }

  @Post("password-recovery/verify")
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verifyPasswordRecovery(@Body() input: VerifyPasswordRecoveryDto) {
    return this.auth.verifyPasswordRecovery(
      input.challengeId,
      input.code,
      input.verificationRequestId,
    );
  }

  @Post("password-recovery/complete")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async completePasswordRecovery(@Body() input: CompletePasswordRecoveryDto): Promise<void> {
    await this.auth.completePasswordRecovery(input.recoveryToken, input.password);
  }

  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse()
  refresh(@Body() input: RefreshDto) {
    return this.auth.refresh(input.refreshToken);
  }

  @Post("logout")
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Body() input: LogoutDto): Promise<void> {
    await this.auth.logout(input.refreshToken);
  }
}
