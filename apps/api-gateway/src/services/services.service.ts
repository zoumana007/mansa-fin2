import { Injectable } from "@nestjs/common";

import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import type { ServicesCatalogSnapshot, ServicesRuntimeResponse } from "./services-runtime.js";

const SERVICES_CAPABILITY_KEY = "services";

@Injectable()
export class ServicesService {
  constructor(private readonly capabilities: CapabilityDecisionService) {}

  async getRuntime(userId: string): Promise<ServicesRuntimeResponse> {
    const capability = await this.capabilities.evaluateForClient(userId, SERVICES_CAPABILITY_KEY);
    const unavailable =
      !capability.visible || !capability.allowed || capability.mode === "MAINTENANCE";

    // No Services catalogue publishing engine is connected yet. Returning null is deliberate:
    // the Client must never fabricate public services, bills, providers, deadlines or official references locally.
    const snapshot: ServicesCatalogSnapshot | null = null;

    return {
      schemaVersion: 1,
      state: unavailable ? "UNAVAILABLE" : "EMPTY",
      capability,
      snapshot,
      message: unavailable
        ? (capability.clientMessage ?? "Services n’est pas disponible pour votre compte.")
        : "Aucun service publié et autorisé n’est disponible pour le moment.",
    };
  }
}
