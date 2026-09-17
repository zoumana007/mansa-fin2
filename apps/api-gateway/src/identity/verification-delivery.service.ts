import { Injectable, ServiceUnavailableException } from "@nestjs/common";

import type { VerificationChallengeChannel } from "../generated/prisma/client.js";

export interface VerificationDeliveryInput {
  challengeId: string;
  channel: VerificationChallengeChannel;
  code: string;
  contact: string;
  purpose: string;
}

export interface VerificationDeliveryResult {
  providerReference?: string;
}

@Injectable()
export class VerificationDeliveryService {
  deliver(input: VerificationDeliveryInput): Promise<VerificationDeliveryResult> {
    void input;
    return Promise.reject(
      new ServiceUnavailableException("Verification delivery is not configured"),
    );
  }
}
