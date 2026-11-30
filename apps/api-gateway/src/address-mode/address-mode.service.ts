import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";

export interface AddressModeDraftInput {
  countryCode: string;
  manualEntryEnabled: boolean;
  mapSelectionEnabled: boolean;
  mapStyleUrl?: string;
  mapAttribution?: string;
  sourceReference?: string;
}

@Injectable()
export class AddressModeService {
  constructor(private readonly prisma: PrismaService) {}

  list(countryCode?: string) {
    return this.prisma.addressModeConfiguration.findMany({
      ...(countryCode === undefined
        ? {}
        : { where: { countryCode: normalizeCountry(countryCode) } }),
      orderBy: [{ countryCode: "asc" }, { version: "desc" }],
    });
  }

  async getPublished(countryCode: string) {
    const configuration = await this.prisma.addressModeConfiguration.findFirst({
      where: { countryCode: normalizeCountry(countryCode), status: "PUBLISHED" },
      orderBy: { version: "desc" },
      select: {
        countryCode: true,
        manualEntryEnabled: true,
        mapAttribution: true,
        mapSelectionEnabled: true,
        mapStyleUrl: true,
        version: true,
      },
    });
    if (configuration === null)
      throw new NotFoundException("Address mode is not configured for this country");
    return configuration;
  }

  async createDraft(input: AddressModeDraftInput, actorUserId: string, reason: string) {
    const normalized = normalizeInput(input);
    return this.prisma.$transaction(async (database) => {
      const latest = await database.addressModeConfiguration.findFirst({
        where: { countryCode: normalized.countryCode },
        orderBy: { version: "desc" },
      });
      const configuration = await database.addressModeConfiguration.create({
        data: { ...normalized, createdByUserId: actorUserId, version: (latest?.version ?? 0) + 1 },
      });
      await audit(database, actorUserId, "address_mode.draft.created", configuration.id, reason, {
        countryCode: normalized.countryCode,
        version: configuration.version,
      });
      return configuration;
    });
  }

  async submit(id: string, actorUserId: string, reason: string) {
    return this.transition(id, "DRAFT", "REVIEW", actorUserId, reason);
  }

  async approve(id: string, actorUserId: string, reason: string) {
    const configuration = await this.require(id);
    if (configuration.createdByUserId === actorUserId)
      throw new ConflictException("Configuration maker cannot approve it");
    return this.transition(id, "REVIEW", "APPROVED", actorUserId, reason, {
      approvedByUserId: actorUserId,
    });
  }

  async publish(id: string, actorUserId: string, reason: string) {
    const configuration = await this.require(id);
    if (
      configuration.createdByUserId === actorUserId ||
      configuration.approvedByUserId === actorUserId
    ) {
      throw new ConflictException("Configuration maker or approver cannot publish it");
    }
    return this.prisma.$transaction(async (database) => {
      const updated = await database.addressModeConfiguration.updateMany({
        where: { id, status: "APPROVED" },
        data: { status: "PUBLISHED", publishedAt: new Date(), publishedByUserId: actorUserId },
      });
      if (updated.count !== 1)
        throw new ConflictException("Address mode configuration changed or is not ready");
      await database.addressModeConfiguration.updateMany({
        where: { countryCode: configuration.countryCode, status: "PUBLISHED", id: { not: id } },
        data: { status: "RETIRED" },
      });
      await audit(database, actorUserId, "address_mode.published", id, reason, {
        countryCode: configuration.countryCode,
      });
      const published = await database.addressModeConfiguration.findUnique({ where: { id } });
      if (published === null) throw new NotFoundException("Address mode configuration not found");
      return published;
    });
  }

  private async transition(
    id: string,
    from: "DRAFT" | "REVIEW",
    to: "REVIEW" | "APPROVED",
    actorUserId: string,
    reason: string,
    data: Record<string, unknown> = {},
  ) {
    return this.prisma.$transaction(async (database) => {
      const updated = await database.addressModeConfiguration.updateMany({
        where: { id, status: from },
        data: { status: to, ...data },
      });
      if (updated.count !== 1)
        throw new ConflictException("Address mode configuration changed or is not ready");
      await audit(database, actorUserId, `address_mode.${to.toLowerCase()}`, id, reason);
      const configuration = await database.addressModeConfiguration.findUnique({ where: { id } });
      if (configuration === null)
        throw new NotFoundException("Address mode configuration not found");
      return configuration;
    });
  }

  private async require(id: string) {
    const configuration = await this.prisma.addressModeConfiguration.findUnique({ where: { id } });
    if (configuration === null) throw new NotFoundException("Address mode configuration not found");
    return configuration;
  }
}

function normalizeCountry(value: string) {
  const countryCode = value.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(countryCode))
    throw new BadRequestException("Country code must be ISO 3166-1 alpha-2");
  return countryCode;
}

function normalizeInput(input: AddressModeDraftInput) {
  if (!input.manualEntryEnabled && !input.mapSelectionEnabled)
    throw new BadRequestException("At least one address mode must be enabled");
  const mapStyleUrl = input.mapStyleUrl?.trim();
  if (input.mapSelectionEnabled && mapStyleUrl === undefined)
    throw new BadRequestException("A map style is required when map selection is enabled");
  if (mapStyleUrl !== undefined) validateSafeClientStyleUrl(mapStyleUrl);
  return {
    countryCode: normalizeCountry(input.countryCode),
    manualEntryEnabled: input.manualEntryEnabled,
    mapSelectionEnabled: input.mapSelectionEnabled,
    ...(mapStyleUrl === undefined ? {} : { mapStyleUrl }),
    ...(input.mapAttribution?.trim() === undefined || input.mapAttribution.trim() === ""
      ? {}
      : { mapAttribution: input.mapAttribution.trim() }),
    ...(input.sourceReference?.trim() === undefined || input.sourceReference.trim() === ""
      ? {}
      : { sourceReference: input.sourceReference.trim() }),
  };
}

function validateSafeClientStyleUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new BadRequestException("Map style URL is invalid");
  }
  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.search !== ""
  ) {
    throw new BadRequestException(
      "Map style URL must be public HTTPS and must not contain credentials or query secrets",
    );
  }
}

async function audit(
  database: Pick<PrismaService, "accessAudit">,
  actorUserId: string,
  action: string,
  targetId: string,
  reason: string,
  details?: Record<string, unknown>,
) {
  await database.accessAudit.create({
    data: {
      actorUserId,
      action,
      targetId,
      targetType: "address_mode_configuration",
      reason,
      ...(details === undefined ? {} : { details }),
    },
  });
}
