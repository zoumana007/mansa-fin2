import { Body, Controller, Get, Header, Param, Post, Put, Query, Req } from "@nestjs/common";
import {
  ArrayMinSize,
  IsArray,
  IsOptional,
  IsUUID,
  Matches,
  ValidateNested,
} from "class-validator";
import { Type } from "class-transformer";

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

class ConversationEnvelopeDto {
  @IsUUID()
  recipientKeyId!: string;

  @Matches(/^X25519_XSALSA20_POLY1305_V1$/)
  algorithm!: "X25519_XSALSA20_POLY1305_V1";

  @Matches(/^[A-Za-z0-9_-]{16,300}$/)
  nonce!: string;

  @Matches(/^[A-Za-z0-9_-]{1,30000}$/)
  ciphertext!: string;
}

class SubmitConversationMessageDto {
  @IsUUID()
  clientMessageId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ConversationEnvelopeDto)
  envelopes!: ConversationEnvelopeDto[];
}

class ConversationMessagePageQueryDto {
  @IsOptional()
  @IsUUID()
  before?: string;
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

  @Get()
  listOwnConversations(@Req() request: AuthenticatedRequest) {
    return this.conversations.listOwnConversations(request.authentication);
  }

  @Get("me/thread/:publicReference")
  @Header("Cache-Control", "no-store")
  findOwnConversation(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.conversations.findOwnConversation(request.authentication, publicReference);
  }

  @Get(":publicReference/messages")
  listOwnDeviceEnvelopes(
    @Param("publicReference") publicReference: string,
    @Query() query: ConversationMessagePageQueryDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.conversations.listOwnDeviceEnvelopes(
      request.authentication,
      publicReference,
      query.before,
    );
  }

  @Get(":publicReference/expense-shares")
  @Header("Cache-Control", "no-store")
  listConversationExpenseShares(
    @Param("publicReference") publicReference: string,
    @Query("expenseReference") expenseReference: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.conversations.listConversationExpenseShares(
      request.authentication,
      publicReference,
      expenseReference,
    );
  }

  @Get(":publicReference/transfers")
  @Header("Cache-Control", "no-store")
  listConversationTransfers(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.conversations.listConversationTransfers(request.authentication, publicReference);
  }

  @Get(":publicReference/device-keys")
  listConversationDeviceKeys(
    @Param("publicReference") publicReference: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.conversations.listConversationDeviceKeys(request.authentication, publicReference);
  }

  @Post(":publicReference/messages")
  submitOpaqueMessage(
    @Param("publicReference") publicReference: string,
    @Body() input: SubmitConversationMessageDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.conversations.submitOpaqueMessage(request.authentication, publicReference, input);
  }
}
