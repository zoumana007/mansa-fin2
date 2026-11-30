import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { AddressModeService } from "../address-mode/address-mode.service.js";
import { TokenService } from "../identity/token.service.js";
import { normalizePhoneContact } from "../identity/contact-normalization.js";
import type {
  CreateClientAddressDto,
  UpdateClientAddressDto,
  UpsertProfileDto,
} from "./dto/profile.dto.js";
import { maskFamilyName } from "./profile-policy.js";
const unique = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly addressModes?: AddressModeService,
  ) {}
  getSelf(userId: string) {
    return this.prisma.userProfile.findUnique({ where: { userId } });
  }
  async upsert(input: UpsertProfileDto, userId: string) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.userProfile.findUnique({ where: { userId } });
        const profile = await tx.userProfile.upsert({
          where: { userId },
          create: {
            userId,
            mansaIdentifier: `mansa_${randomUUID().replaceAll("-", "").slice(0, 20)}`,
            username: input.username,
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
          },
          update: {
            username: input.username,
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
            version: { increment: 1 },
          },
        });
        await tx.userProfileAudit.create({
          data: {
            profileId: profile.id,
            actorUserId: userId,
            action: current === null ? "profile.create" : "profile.update",
          },
        });
        return profile;
      });
    } catch (e) {
      if (unique(e)) throw new ConflictException("Username already exists");
      throw e;
    }
  }
  async resolve(handle: string, userId: string) {
    const profile = await this.prisma.userProfile.findFirst({
      where: { OR: [{ username: handle }, { mansaIdentifier: handle }] },
      include: { user: { select: { kycProfile: { select: { status: true, level: true } } } } },
    });
    if (profile === null || profile.userId === userId)
      throw new NotFoundException("Recipient not found");
    return {
      mansaIdentifier: profile.mansaIdentifier,
      username: profile.username,
      firstName: profile.firstName,
      lastNameMasked: maskFamilyName(profile.lastName),
      verified: profile.user.kycProfile?.status === "APPROVED",
      verificationLevel: profile.user.kycProfile?.level ?? "LEVEL_0",
    };
  }
  async resolvePhoneContacts(contacts: string[], userId: string, defaultCountryCode?: string) {
    const normalized = [
      ...new Set(
        contacts.flatMap((contact) => {
          const normalizedContact = normalizePhoneContact(contact, defaultCountryCode);
          return normalizedContact === null ? [] : [normalizedContact];
        }),
      ),
    ];
    if (normalized.length === 0) return [];
    const hashes = normalized.map((contact) => this.tokens.hash(contact));
    const proofs = await this.prisma.contactProof.findMany({
      where: {
        contactType: "PHONE",
        status: "ACTIVE",
        contactHash: { in: hashes },
        userId: { not: userId },
        OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
      },
      include: {
        user: { include: { profile: true, kycProfile: { select: { status: true, level: true } } } },
      },
      take: 500,
    });
    const phonesByHash = new Map(normalized.map((contact) => [this.tokens.hash(contact), contact]));
    // A person may have more than one verified phone number in a device address book.
    // The client must receive one recipient, not duplicate transfer targets.
    const seenRecipients = new Set<string>();
    return proofs.flatMap((proof) => {
      const phoneNumber = phonesByHash.get(proof.contactHash);
      const profile = proof.user.profile;
      if (
        phoneNumber === undefined ||
        profile === null ||
        proof.user.kycProfile?.status !== "APPROVED" ||
        seenRecipients.has(profile.mansaIdentifier)
      )
        return [];
      seenRecipients.add(profile.mansaIdentifier);
      return [
        {
          phoneNumber,
          mansaIdentifier: profile.mansaIdentifier,
          username: profile.username,
          firstName: profile.firstName,
          lastNameMasked: maskFamilyName(profile.lastName),
          verified: true,
          verificationLevel: proof.user.kycProfile.level,
        },
      ];
    });
  }

  listAddresses(userId: string) {
    return this.prisma.clientAddress.findMany({
      where: { userId, archivedAt: null },
      orderBy: [{ isDelivery: "desc" }, { updatedAt: "desc" }],
      include: { locationPoint: true },
    });
  }

  async createAddress(input: CreateClientAddressDto, userId: string) {
    await this.assertLocationAllowed(input.countryCode, input.location);
    return this.prisma.$transaction(async (database) => {
      if (input.isDelivery === true) {
        await database.clientAddress.updateMany({
          where: { userId, archivedAt: null, isDelivery: true },
          data: { isDelivery: false, version: { increment: 1 } },
        });
      }
      const address = await database.clientAddress.create({
        data: {
          userId,
          label: input.label.trim(),
          recipientName: input.recipientName.trim(),
          line1: input.line1?.trim() ?? null,
          line2: input.line2?.trim() ?? null,
          city: input.city.trim(),
          region: input.region?.trim() ?? null,
          postalCode: input.postalCode?.trim() ?? null,
          neighborhood: input.neighborhood?.trim() ?? null,
          landmark: input.landmark?.trim() ?? null,
          contactPhone: input.contactPhone?.trim() ?? null,
          deliveryInstructions: input.deliveryInstructions?.trim() ?? null,
          pickupPointLabel: input.pickupPointLabel?.trim() ?? null,
          countryCode: input.countryCode,
          isDelivery: input.isDelivery ?? false,
          ...(input.location === undefined
            ? {}
            : { locationPoint: { create: locationData(input.location) } }),
        },
      });
      await database.clientAddressAudit.create({
        data: { addressId: address.id, actorUserId: userId, action: "address.create" },
      });
      return address;
    });
  }

  async updateAddress(addressId: string, input: UpdateClientAddressDto, userId: string) {
    return this.prisma.$transaction(async (database) => {
      const address = await database.clientAddress.findFirst({
        where: { id: addressId, userId, archivedAt: null },
      });
      if (address === null) throw new NotFoundException("Address not found");
      await this.assertLocationAllowed(input.countryCode ?? address.countryCode, input.location);
      if (input.isDelivery === true) {
        await database.clientAddress.updateMany({
          where: { userId, archivedAt: null, isDelivery: true, id: { not: addressId } },
          data: { isDelivery: false, version: { increment: 1 } },
        });
      }
      const updated = await database.clientAddress.update({
        where: { id: addressId },
        data: {
          ...(input.label === undefined ? {} : { label: input.label.trim() }),
          ...(input.recipientName === undefined
            ? {}
            : { recipientName: input.recipientName.trim() }),
          ...(input.line1 === undefined ? {} : { line1: nullableText(input.line1) }),
          ...(input.line2 === undefined ? {} : { line2: nullableText(input.line2) }),
          ...(input.city === undefined ? {} : { city: input.city.trim() }),
          ...(input.region === undefined ? {} : { region: nullableText(input.region) }),
          ...(input.postalCode === undefined ? {} : { postalCode: nullableText(input.postalCode) }),
          ...(input.neighborhood === undefined
            ? {}
            : { neighborhood: nullableText(input.neighborhood) }),
          ...(input.landmark === undefined ? {} : { landmark: nullableText(input.landmark) }),
          ...(input.contactPhone === undefined
            ? {}
            : { contactPhone: nullableText(input.contactPhone) }),
          ...(input.deliveryInstructions === undefined
            ? {}
            : { deliveryInstructions: nullableText(input.deliveryInstructions) }),
          ...(input.pickupPointLabel === undefined
            ? {}
            : { pickupPointLabel: nullableText(input.pickupPointLabel) }),
          ...(input.countryCode === undefined ? {} : { countryCode: input.countryCode }),
          ...(input.isDelivery === undefined ? {} : { isDelivery: input.isDelivery }),
          ...(input.location === undefined
            ? {}
            : {
                locationPoint: {
                  upsert: {
                    create: locationData(input.location),
                    update: { ...locationData(input.location), version: { increment: 1 } },
                  },
                },
              }),
          version: { increment: 1 },
        },
      });
      await database.clientAddressAudit.create({
        data: {
          addressId,
          actorUserId: userId,
          action: "address.update",
          details: { fields: Object.keys(input), locationUpdated: input.location !== undefined },
        },
      });
      return updated;
    });
  }

  async archiveAddress(addressId: string, userId: string) {
    return this.prisma.$transaction(async (database) => {
      const address = await database.clientAddress.findFirst({
        where: { id: addressId, userId, archivedAt: null },
      });
      if (address === null) throw new NotFoundException("Address not found");
      const archived = await database.clientAddress.update({
        where: { id: addressId },
        data: { archivedAt: new Date(), isDelivery: false, version: { increment: 1 } },
      });
      await database.clientAddressAudit.create({
        data: { addressId, actorUserId: userId, action: "address.archive" },
      });
      return archived;
    });
  }

  async removeAddressLocation(addressId: string, userId: string) {
    return this.prisma.$transaction(async (database) => {
      const address = await database.clientAddress.findFirst({
        where: { id: addressId, userId, archivedAt: null },
        select: { locationPoint: { select: { id: true } } },
      });
      if (address === null) throw new NotFoundException("Address not found");
      if (address.locationPoint === null) return { removed: false };
      await database.locationPoint.delete({ where: { id: address.locationPoint.id } });
      await database.clientAddressAudit.create({
        data: { addressId, actorUserId: userId, action: "address.location.remove" },
      });
      return { removed: true };
    });
  }

  private async assertLocationAllowed(
    countryCode: string,
    location: CreateClientAddressDto["location"],
  ) {
    if (location === undefined) return;
    if (this.addressModes === undefined)
      throw new BadRequestException("Address map policy is unavailable");
    const mode = await this.addressModes.getPublished(countryCode);
    if (!mode.mapSelectionEnabled || mode.mapStyleUrl === null) {
      throw new BadRequestException("Map selection is not enabled for this country");
    }
  }
}

function locationData(location: NonNullable<CreateClientAddressDto["location"]>) {
  return {
    latitude: location.latitude,
    longitude: location.longitude,
    ...(location.accuracyMeters === undefined ? {} : { accuracyMeters: location.accuracyMeters }),
    sourceType: "MAP_PIN",
    purpose: "ADDRESS_DELIVERY",
    precisionClass: "USER_SELECTED_PIN",
    retentionClass: "ACCOUNT_ACTIVE",
  };
}

function nullableText(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed === undefined || trimmed === "" ? null : trimmed;
}
