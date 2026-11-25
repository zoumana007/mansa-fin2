import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { UnauthorizedException } from "@nestjs/common";
import { AuthService } from "../src/identity/auth.service.js";

void test("a successful reset invalidates sessions and records only one security alert", async () => {
  let claimed = false;
  let revoked = 0;
  let alerts = 0;
  const db = {
    verificationChallenge: {
      findFirst: () => Promise.resolve({ id: "challenge" }),
      updateMany: () => {
        const count = claimed ? 0 : 1;
        claimed = true;
        return Promise.resolve({ count });
      },
    },
    authenticationMethod: { update: () => Promise.resolve() },
    userSession: {
      updateMany: () => {
        revoked++;
        return Promise.resolve({ count: 1 });
      },
    },
    wallet: { findFirst: () => Promise.resolve({ countryCode: "ML", environment: "sandbox" }) },
  };
  const service = new AuthService(
    {
      ...db,
      $transaction: <T>(fn: (tx: typeof db) => Promise<T>) => fn(db),
    } as never,
    {
      verifyPasswordRecoveryToken: () =>
        Promise.resolve({ userId: "user", challengeId: "challenge" }),
    } as never,
    {} as never,
    {
      createWithClient: (tx: unknown, input: { category: string; idempotencyKey: string }) => {
        assert.equal(tx, db);
        assert.equal(input.category, "SECURITY");
        assert.equal(input.idempotencyKey, "password-recovered:challenge");
        alerts++;
        return Promise.resolve();
      },
    } as never,
  );
  await service.completePasswordRecovery("token", "ExamplePassword123");
  await assert.rejects(
    service.completePasswordRecovery("token", "ExamplePassword456"),
    UnauthorizedException,
  );
  assert.equal(revoked, 1);
  assert.equal(alerts, 1);
});

void test("password recovery responds with the same fields without issuing to nonexistent accounts", async () => {
  const actualId = "a38fc335-d53b-4984-a2a6-ffe4f33ee39a";
  let issues = 0;
  const service = new AuthService(
    {
      user: {
        findUnique: ({ where }: { where: { email: string } }) =>
          Promise.resolve(
            where.email === "known@example.test"
              ? { id: "user", countryCode: "ML", status: "ACTIVE" }
              : null,
          ),
      },
    } as never,
    {} as never,
    {
      issue: () => {
        issues++;
        return Promise.resolve({ challengeId: actualId });
      },
    } as never,
  );
  const known = await service.startPasswordRecovery("known@example.test");
  const unknown = await service.startPasswordRecovery("unknown@example.test");
  assert.deepEqual(Object.keys(known), Object.keys(unknown));
  assert.equal(known.challengeId, actualId);
  assert.match(unknown.challengeId, /^[a-f0-9-]{36}$/);
  assert.notEqual(unknown.challengeId, actualId);
  assert.equal(issues, 1);
});

void test("a replay must still prove possession of the original recovery code", async () => {
  const digest = (code: string) => createHash("sha256").update(code).digest("hex");
  const challenge = {
    purpose: "PASSWORD_RECOVERY_EMAIL",
    userId: "user",
    challengeHash: digest("123456"),
    expiresAt: new Date(Date.now() + 60_000),
  };
  let tokens = 0;
  const service = new AuthService(
    {
      verificationChallenge: { findUnique: () => Promise.resolve(challenge) },
    } as never,
    {
      hash: digest,
      createPasswordRecoveryToken: () => {
        tokens++;
        return Promise.resolve("recovery-token");
      },
    } as never,
    { verify: () => Promise.resolve({ verified: true }) } as never,
  );
  await assert.rejects(
    service.verifyPasswordRecovery("challenge", "123457", "attempt"),
    UnauthorizedException,
  );
  assert.equal(tokens, 0);
  assert.deepEqual(await service.verifyPasswordRecovery("challenge", "123456", "attempt"), {
    recoveryToken: "recovery-token",
  });
  challenge.expiresAt = new Date(0);
  await assert.rejects(
    service.verifyPasswordRecovery("challenge", "123456", "attempt"),
    UnauthorizedException,
  );
  assert.equal(tokens, 1);
});
