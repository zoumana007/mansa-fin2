import assert from "node:assert/strict";
import test from "node:test";
import { validate } from "class-validator";

import { ResolvePhoneContactsDto } from "../src/profile/dto/profile.dto.js";
import { ProfileService } from "../src/profile/profile.service.js";

void test("phone contact lookup rejects oversized entries before phone normalization", async () => {
  const input = Object.assign(new ResolvePhoneContactsDto(), {
    contacts: ["+22376123456", "x".repeat(65)],
  });
  const errors = await validate(input);
  assert.equal(errors.some((error) => error.property === "contacts"), true);
});

void test("phone contact resolution returns only verified Mansa recipients", async () => {
  const requestedHashes: string[] = [];
  const tokens = { hash: (value: string) => `hash:${value}` };
  const service = new ProfileService(
    {
      contactProof: {
        findMany: ({ where }: { where: { contactHash: { in: string[] } } }) => {
          requestedHashes.push(...where.contactHash.in);
          return Promise.resolve([
            {
              contactHash: "hash:+22376123456",
              user: {
                profile: {
                  mansaIdentifier: "mansa_mamadou",
                  username: "mamadou",
                  firstName: "Mamadou",
                  lastName: "Traoré",
                },
                kycProfile: { status: "APPROVED", level: "LEVEL_1" },
              },
            },
            {
              contactHash: "hash:+33612345678",
              user: { profile: null, kycProfile: { status: "APPROVED", level: "LEVEL_1" } },
            },
            {
              contactHash: "hash:+22370112233",
              user: {
                profile: {
                  mansaIdentifier: "mansa_mamadou",
                  username: "mamadou",
                  firstName: "Mamadou",
                  lastName: "Traoré",
                },
                kycProfile: { status: "APPROVED", level: "LEVEL_1" },
              },
            },
          ]);
        },
      },
    } as never,
    tokens as never,
  );

  const matches = await service.resolvePhoneContacts(
    [
      "+223 76 12 34 56",
      "+22376123456",
      "76 12 34 56",
      "+22370112233",
      "not-a-phone",
    ],
    "current-user",
    "ML",
  );

  assert.deepEqual(requestedHashes, ["hash:+22376123456", "hash:+22370112233"]);
  assert.deepEqual(matches, [
    {
      phoneNumber: "+22376123456",
      mansaIdentifier: "mansa_mamadou",
      username: "mamadou",
      firstName: "Mamadou",
      lastNameMasked: "T*****",
      verified: true,
      verificationLevel: "LEVEL_1",
    },
  ]);
});
