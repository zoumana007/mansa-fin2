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
            status: "SENT",
          }),
        updateMany: (input: unknown) => {
          updates.push(input);
          return Promise.resolve({ count: 1 });
        },
      },
      verificationAttempt: {
        create: () => Promise.resolve({ id: "attempt-id" }),
        findUnique: () => Promise.resolve(null),
        update: () => Promise.resolve({}),
      },
    } as never,
    { hash: (value: string) => `hash:${value}` } as never,
  );

  assert.deepEqual(
    await service.verify({
      challengeId: "challenge-id",
      code: "123456",
      userId: "user-id",
      verificationRequestId: "request-id",
    }),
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
            status: "SENT",
          }),
        updateMany: (input: { data: { attempts?: number; status?: string } }) => {
          updates.push(input);
          return Promise.resolve({ count: 1 });
        },
      },
      verificationAttempt: {
        create: () => Promise.resolve({ id: "attempt-id" }),
        findUnique: () => Promise.resolve(null),
        update: () => Promise.resolve({}),
      },
    } as never,
    { hash: (value: string) => `hash:${value}` } as never,
  );

  await assert.rejects(
    service.verify({
      challengeId: "challenge-id",
      code: "000000",
      userId: "user-id",
      verificationRequestId: "request-id",
    }),
  );
  assert.equal(updates.length, 1);
  assert.deepEqual(updates[0]?.data, { attempts: 5, status: "LOCKED" });
});

void test("a lost success response can be retried without consuming another attempt", async () => {
  let challengeReads = 0;
  let attemptCreates = 0;
  const service = new VerificationChallengeService(
    {
      verificationAttempt: {
        create: () => {
          attemptCreates += 1;
          return Promise.resolve({ id: "unexpected" });
        },
        findUnique: () =>
          Promise.resolve({
            challenge: { userId: "user-id" },
            result: "VERIFIED",
          }),
      },
      verificationChallenge: {
        findFirst: () => {
          challengeReads += 1;
          return Promise.resolve(null);
        },
      },
    } as never,
    { hash: () => "unused" } as never,
  );

  assert.deepEqual(
    await service.verify({
      challengeId: "challenge-id",
      code: "123456",
      userId: "user-id",
      verificationRequestId: "request-id",
    }),
    { challengeId: "challenge-id", verified: true },
  );
  assert.equal(attemptCreates, 0);
  assert.equal(challengeReads, 0);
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

void test("issuing a challenge stores only hashes and never returns the OTP", async () => {
  let created: { data: Record<string, unknown> } | undefined;
  const transaction = {
    verificationChallenge: {
      findUnique: () => Promise.resolve(null),
      updateMany: () => Promise.resolve({ count: 0 }),
      create: (input: { data: Record<string, unknown> }) => {
        created = input;
        return Promise.resolve({
          expiresAt: new Date("2026-09-13T12:05:00.000Z"),
          id: "challenge-id",
          maskedContact: "+223 •• •• 34 56",
          status: "CREATED",
        });
      },
    },
  };
  type TransactionWork = (tx: typeof transaction) => Promise<unknown>;
  const service = new VerificationChallengeService(
    {
      $transaction: (work: TransactionWork | Promise<unknown>[]) =>
        typeof work === "function"
          ? work(transaction)
          : Promise.all(work),
      verificationChallenge: { updateMany: () => Promise.resolve({ count: 1 }) },
      verificationDeliveryAttempt: { updateMany: () => Promise.resolve({ count: 1 }) },
    } as never,
    { hash: (value: string) => `digest-${String(value.length)}` } as never,
    { deliver: () => Promise.resolve({ providerReference: "provider-reference" }) },
  );

  const result = await service.issue({
    application: "MANSA_CLIENT_MOBILE",
    clientRequestId: "client-request-id",
    channel: "SMS",
    contact: "+22376123456",
    contactType: "PHONE",
    countryCode: "ML",
    maskedContact: "+223 •• •• 34 56",
    policyVersion: "2026-09",
    purpose: "SIGNUP_PHONE_VERIFY",
    userId: "user-id",
  });

  assert.deepEqual(result, {
    challengeId: "challenge-id",
    expiresAt: new Date("2026-09-13T12:05:00.000Z"),
    maskedContact: "+223 •• •• 34 56",
    status: "SENT",
  });
  assert.equal("code" in result, false);
  assert.equal(JSON.stringify(created).includes("+22376123456"), false);
});

void test("replaying the same client request reuses its challenge without another delivery", async () => {
  let deliveries = 0;
  const existing = {
    expiresAt: new Date("2026-09-13T12:05:00.000Z"),
    id: "challenge-id",
    maskedContact: "+223 •• •• 34 56",
    requestFingerprint: "digest",
    status: "SENT",
  };
  const service = new VerificationChallengeService(
    {
      $transaction: (work: (tx: unknown) => Promise<unknown>) =>
        work({ verificationChallenge: { findUnique: () => Promise.resolve(existing) } }),
    } as never,
    { hash: () => "digest" } as never,
    {
      deliver: () => {
        deliveries += 1;
        return Promise.resolve({});
      },
    },
  );

  assert.equal(
    (
      await service.issue({
        application: "MANSA_CLIENT_MOBILE",
        clientRequestId: "client-request-id",
        channel: "SMS",
        contact: "+22376123456",
        contactType: "PHONE",
        countryCode: "ML",
        maskedContact: "+223 •• •• 34 56",
        policyVersion: "2026-09",
        purpose: "SIGNUP_PHONE_VERIFY",
        userId: "user-id",
      })
    ).challengeId,
    "challenge-id",
  );
  assert.equal(deliveries, 0);
});

void test("a phone verification purpose cannot be used to verify an email", async () => {
  const service = new VerificationChallengeService({} as never, { hash: () => "hash" } as never);
  await assert.rejects(
    service.issue({
      application: "CLIENT",
      channel: "EMAIL_OTP",
      clientRequestId: "request-id-1234567890",
      contact: "person@example.com",
      contactType: "EMAIL",
      maskedContact: "p•••@example.com",
      policyVersion: "2026-09",
      purpose: "SIGNUP_PHONE_VERIFY",
      userId: "user-id",
    }),
  );
});

void test("challenge status exposes a safe next action for client recovery", async () => {
  const service = new VerificationChallengeService(
    {
      verificationChallenge: {
        findFirst: () =>
          Promise.resolve({
            attempts: 1,
            channel: "SMS",
            expiresAt: new Date("2026-09-13T12:05:00.000Z"),
            maskedContact: "+223 •• •• 34 56",
            maxAttempts: 5,
            resendAvailableAt: new Date("2026-09-13T12:01:00.000Z"),
            status: "SENT",
          }),
      },
    } as never,
    {} as never,
  );

  assert.deepEqual(await service.getStatus("challenge-id", "user-id"), {
    channel: "SMS",
    expiresAt: new Date("2026-09-13T12:05:00.000Z"),
    maskedContact: "+223 •• •• 34 56",
    nextAction: "ENTER_CODE",
    remainingAttempts: 4,
    resendAvailableAt: new Date("2026-09-13T12:01:00.000Z"),
    status: "SENT",
  });
});

void test("a stale active challenge becomes expired when its status is recovered", async () => {
  const updates: unknown[] = [];
  const service = new VerificationChallengeService(
    {
      verificationChallenge: {
        findFirst: () =>
          Promise.resolve({
            attempts: 0,
            channel: "SMS",
            expiresAt: new Date(Date.now() - 1),
            maskedContact: "+223 •• •• 34 56",
            maxAttempts: 5,
            resendAvailableAt: new Date("2026-09-13T12:01:00.000Z"),
            status: "SENT",
          }),
        updateMany: (input: unknown) => (updates.push(input), Promise.resolve({ count: 1 })),
      },
    } as never,
    {} as never,
  );

  const status = await service.getStatus("challenge-id", "user-id");
  assert.equal(status.status, "EXPIRED");
  assert.equal(status.nextAction, "RESTART");
  assert.equal(updates.length, 1);
});
