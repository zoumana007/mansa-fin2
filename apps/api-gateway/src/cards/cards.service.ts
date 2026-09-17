import { Injectable } from "@nestjs/common";

import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import type { CardsRuntimeResponse } from "./cards-runtime.js";

const CARDS_CAPABILITY_KEY = "cards";

@Injectable()
export class CardsService {
  constructor(private readonly capabilities: CapabilityDecisionService) {}

  async getRuntime(userId: string): Promise<CardsRuntimeResponse> {
    const capability = await this.capabilities.evaluateForClient(userId, CARDS_CAPABILITY_KEY);
    const unavailable =
      !capability.visible || !capability.allowed || capability.mode === "MAINTENANCE";

    return {
      schemaVersion: 1,
      state: unavailable ? "UNAVAILABLE" : "EMPTY",
      capability,
      issuerConnected: false,
      products: [],
      cards: [],
      message: unavailable
        ? (capability.clientMessage ??
          "Les cartes Mansa ne sont pas disponibles pour votre compte.")
        : "Aucun émetteur de cartes vérifié n’est encore connecté à ce contexte.",
    };
  }
}
