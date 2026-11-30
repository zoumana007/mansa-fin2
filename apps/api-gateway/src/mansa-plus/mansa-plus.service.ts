import { Injectable } from "@nestjs/common";

import { CapabilityDecisionService } from "../capability/capability-decision.service.js";
import { PrismaService } from "../database/prisma.service.js";
import {
  isMansaPlusRuntimeSectionCollection,
  type MansaPlusExperienceSnapshot,
  type MansaPlusRuntimeState,
} from "./mansa-plus-runtime.js";

const MANSA_PLUS_CAPABILITY_KEY = "mansaPlus";

@Injectable()
export class MansaPlusService {
  constructor(
    private readonly capabilities: CapabilityDecisionService,
    private readonly prisma: PrismaService,
  ) {}

  async getRuntime(userId: string) {
    const capability = await this.capabilities.evaluateForClient(userId, MANSA_PLUS_CAPABILITY_KEY);

    let state: MansaPlusRuntimeState = "EMPTY";
    if (!capability.visible || !capability.allowed || capability.mode === "MAINTENANCE")
      state = "UNAVAILABLE";

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { countryCode: true },
    });
    const now = new Date();
    const localeCandidates =
      user?.countryCode === null || user?.countryCode === undefined
        ? []
        : [`fr-${user.countryCode}`, "fr"];
    const candidates =
      state === "UNAVAILABLE" || user?.countryCode === null || user?.countryCode === undefined
        ? []
        : await this.prisma.mansaPlusExperienceSnapshot.findMany({
            where: {
              appSurface: "CLIENT_MOBILE",
              countryCode: user.countryCode,
              locale: { in: localeCandidates },
              status: "PUBLISHED",
              validFrom: { lte: now },
              OR: [{ validUntil: null }, { validUntil: { gt: now } }],
            },
            orderBy: [{ publishedAt: "desc" }, { version: "desc" }],
            take: 8,
          });
    const candidate = candidates.sort(
      (left, right) =>
        localeCandidates.indexOf(left.locale) - localeCandidates.indexOf(right.locale),
    )[0];
    const snapshot: MansaPlusExperienceSnapshot | null =
      candidate === undefined || !isMansaPlusRuntimeSectionCollection(candidate.sections)
        ? null
        : {
            id: candidate.id,
            version: candidate.version,
            countryCode: candidate.countryCode,
            appSurface: "CLIENT_MOBILE",
            locale: candidate.locale,
            validFrom: candidate.validFrom.toISOString(),
            validUntil: candidate.validUntil?.toISOString() ?? null,
            publishedAt: candidate.publishedAt?.toISOString() ?? candidate.updatedAt.toISOString(),
            schemaVersion: candidate.schemaVersion,
            contentHash: candidate.contentHash,
            assetsManifestVersion: candidate.assetsManifestVersion,
            eligibilityPolicyVersion: candidate.eligibilityPolicyVersion,
            status: "PUBLISHED",
            sections: candidate.sections,
          };

    if (state !== "UNAVAILABLE" && candidate !== undefined && snapshot === null)
      state = "UNAVAILABLE";
    if (snapshot !== null) state = "READY";

    return {
      schemaVersion: 1 as const,
      state,
      capability,
      snapshot,
      message:
        state === "UNAVAILABLE"
          ? (capability.clientMessage ?? "Mansa+ n’est pas disponible pour votre compte.")
          : snapshot === null
            ? "Aucun contenu Mansa+ publié n’est disponible pour le moment."
            : "Mansa+ est prêt.",
    };
  }
}
