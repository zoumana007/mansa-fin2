import assert from "node:assert/strict";
import test from "node:test";

import { VerificationChallengeService } from "../src/identity/verification-challenge.service.js";

void test("contact verification is one-time, bounded and never returns the submitted code", async () => {
  const updates: unknown[] = [];
  const service = new VerificationChallengeService(
    {
      verificationChallenge: {
        findFirst: () =>
          Promise.resolve({
            attempts: 0,
            challengeHash: "hash:123456",
            expiresAt: new Date(Date.now() + 60_000),
            id: "challenge-id",
            maxAttempts: 5,
            status: "PENDING",
          }),
        updateMany: (input: unknown) => {
          updates.push(input);
          return Promise.resolve({ count: 1 });
        },
      },
    } as never,
    { hash: (value: string) => `hash:${value}` } as never,
  );

  assert.deepEqual(
    await service.verify({ challengeId: "challenge-id", code: "123456", userId: "user-id" }),
    { challengeId: "challenge-id", verified: true },
  );
  assert.equal(JSON.stringify(updates).includes("123456"), false);
});

void test("an invalid code consumes an attempt and never verifies the challenge", async () => {
  const updates: { data: { attempts?: number; status?: string } }[] = [];
  const service = new VerificationChallengeService(
    {
      verificationChallenge: {
        findFirst: () =>
          Promise.resolve({
            attempts: 4,
            challengeHash: "hash:123456",
            expiresAt: new Date(Date.now() + 60_000),
            id: "challenge-id",
            maxAttempts: 5,
            status: "PENDING",
          }),
        updateMany: (input: { data: { attempts?: number; status?: string } }) => {
          updates.push(input);
          return Promise.resolve({ count: 1 });
        },
      },
    } as never,
    { hash: (value: string) => `hash:${value}` } as never,
  );

  await assert.rejects(
    service.verify({ challengeId: "challenge-id", code: "000000", userId: "user-id" }),
  );
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0]?.data, { attempts: 5, status: "BLOCKED" });
});

void test("a verified challenge promotes exactly one auditable contact proof", async () => {
  const audit: unknown[] = [];
  const service = new VerificationChallengeService(
    {
      $transaction: (work: (tx: unknown) => Promise<unknown>) =>
        work({
          verificationChallenge: {
            findFirst: () =>
              Promise.resolve({
                application: "MANSA_CLIENT_MOBILE",
                contactHash: "hash:+22376123456",
                contactProof: null,
                contactType: "PHONE",
                countryCode: "ML",
                id: "challenge-id",
                maskedContact: "+223 •• •• 34 56",
                policyVersion: "2026-09",
                purpose: "SIGNUP_PHONE_VERIFY",
              }),
          },
          contactProof: {
            findFirst: () => Promise.resolve(null),
            create: () => Promise.resolve({ id: "proof-id", status: "ACTIVE" }),
          },
          contactProofAudit: { create: (input: unknown) => (audit.push(input), Promise.resolve()) },
        }),
    } as never,
    { hash: (value: string) => `hash:${value}` } as never,
  );

  assert.deepEqual(
    await service.promoteContactProof({
      challengeId: "challenge-id",
      proofStrength: "CONTACT_OWNERSHIP_BASIC",
      userId: "user-id",
    }),
    { id: "proof-id", status: "ACTIVE" },
  );
  assert.equal(JSON.stringify(audit).includes("+22376123456"), false);
  assert.equal(audit.length, 1);
});
