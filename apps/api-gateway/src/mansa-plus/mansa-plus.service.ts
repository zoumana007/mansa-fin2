import { Injectable } from "@nestjs/common";

import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import type { MansaPlusExperienceSnapshot, MansaPlusRuntimeState } from "./mansa-plus-runtime.js";

const MANSA_PLUS_CAPABILITY_KEY = "mansaPlus";

@Injectable()
export class MansaPlusService {
  constructor(private readonly capabilities: CapabilityDecisionService) {}

  async getRuntime(userId: string) {
    const capability = await this.capabilities.evaluateForClient(userId, MANSA_PLUS_CAPABILITY_KEY);

    let state: MansaPlusRuntimeState = "EMPTY";
    if (!capability.visible || !capability.allowed || capability.mode === "MAINTENANCE")
      state = "UNAVAILABLE";

    // No loyalty/rewards publishing engine is connected yet. Returning null is deliberate:
    // the Client must never fabricate points, partners, campaigns or offers locally.
    const snapshot: MansaPlusExperienceSnapshot | null = null;

    return {
      schemaVersion: 1 as const,
      state,
      capability,
      snapshot,
      message:
        state === "UNAVAILABLE"
          ? (capability.clientMessage ?? "Mansa+ n’est pas disponible pour votre compte.")
          : "Aucun contenu Mansa+ publié n’est disponible pour le moment.",
    };
  }
}
