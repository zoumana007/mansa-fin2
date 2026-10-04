import { Body, Controller, Get, Put, Req } from "@nestjs/common";
import { IsUUID, Matches } from "class-validator";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import { PaymentConversationService } from "./payment-conversation.service.js";

class RegisterConversationDeviceKeyDto {
  @IsUUID()
  keyId!: string;

  // Base64url encoding of the 32-byte X25519 public key; never private key material.
  @Matches(/^[A-Za-z0-9_-]{43}$/)
  publicKey!: string;
}

@Controller("v1/payment-conversations")
@RequireAuthenticated()
export class PaymentConversationController {
  constructor(private readonly conversations: PaymentConversationService) {}

  @Get("device-keys/me")
  listOwnDeviceKeys(@Req() request: AuthenticatedRequest) {
    return this.conversations.listOwnDeviceKeys(request.authentication);
  }

  @Put("device-keys/me")
  registerOwnDeviceKey(
    @Body() input: RegisterConversationDeviceKeyDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.conversations.registerOwnDeviceKey(request.authentication, input);
  }
}
