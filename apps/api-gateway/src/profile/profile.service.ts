import { randomUUID } from "node:crypto";
import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { TokenService } from "../identity/token.service.js";
import { normalizePhoneContact } from "../identity/contact-normalization.js";
import type { UpsertProfileDto } from "./dto/profile.dto.js";
import { maskFamilyName } from "./profile-policy.js";
const unique = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && e.code === "P2002";
@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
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
}
