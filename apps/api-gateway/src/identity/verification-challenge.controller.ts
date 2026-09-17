import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from "@nestjs/common";
import { ApiOkResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";

import { RequireAuthenticated } from "../security/access.decorators.js";
import type { AuthenticatedRequest } from "../security/authenticated-request.js";
import {
  maskVerificationContact,
  normalizeEmailContact,
  normalizePhoneContact,
} from "./contact-normalization.js";
import {
  CreateVerificationChallengeDto,
  VerifyVerificationChallengeDto,
} from "./dto/verification-challenge.dto.js";
import { VerificationChallengeService } from "./verification-challenge.service.js";

@ApiTags("identity-verification")
@Controller("v1/verification-challenges")
@RequireAuthenticated()
export class VerificationChallengeController {
  constructor(private readonly challenges: VerificationChallengeService) {}

  @Post()
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  create(@Body() input: CreateVerificationChallengeDto, @Req() request: AuthenticatedRequest) {
    const contact =
      input.contactType === "PHONE"
        ? normalizePhoneContact(input.contact, input.countryCode)
        : normalizeEmailContact(input.contact);
    if (contact === null) throw new BadRequestException("Invalid verification contact");
    return this.challenges.issue({
      application: "CLIENT",
      channel: input.channel,
      clientRequestId: input.clientRequestId,
      contact,
      contactType: input.contactType,
      ...(input.contactType === "PHONE" && input.countryCode !== undefined
        ? { countryCode: input.countryCode }
        : {}),
      maskedContact: maskVerificationContact(contact, input.contactType),
      policyVersion: "2026-09",
      purpose: input.purpose,
      userId: request.authentication.userId,
    });
  }

  @Post(":challengeId/verify")
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  verify(
    @Param("challengeId", new ParseUUIDPipe()) challengeId: string,
    @Body() input: VerifyVerificationChallengeDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.challenges.verify({
      challengeId,
      code: input.code,
      ...(input.source === undefined ? {} : { source: input.source }),
      userId: request.authentication.userId,
      verificationRequestId: input.verificationRequestId,
    });
  }

  @Post(":challengeId/contact-proof")
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  promoteContactProof(
    @Param("challengeId", new ParseUUIDPipe()) challengeId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.challenges.promoteContactProof({
      challengeId,
      proofStrength: "CONTACT_OWNERSHIP_BASIC",
      userId: request.authentication.userId,
    });
  }

  @Get(":challengeId")
  @ApiOkResponse()
  get(
    @Param("challengeId", new ParseUUIDPipe()) challengeId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.challenges.getStatus(challengeId, request.authentication.userId);
  }
}
