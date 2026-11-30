import assert from "node:assert/strict";
import test from "node:test";

import { LoyaltyService, summarizePointEntries } from "../src/loyalty/loyalty.service.js";

void test("the points summary excludes expired and non-posted entries from the available balance", () => {
  const now = new Date("2026-10-20T12:00:00.000Z");
  const summary = summarizePointEntries(
    [
      {
        id: "earned",
        amount: 100n,
        status: "POSTED",
        type: "EARN",
        createdAt: now,
        expiresAt: null,
      },
      {
        id: "redeemed",
        amount: -25n,
        status: "POSTED",
        type: "REDEEM",
        createdAt: now,
        expiresAt: null,
      },
      {
        id: "pending",
        amount: 50n,
        status: "PENDING",
        type: "EARN",
        createdAt: now,
        expiresAt: null,
      },
      {
        id: "expired",
        amount: 40n,
        status: "POSTED",
        type: "EARN",
        createdAt: now,
        expiresAt: new Date("2026-10-01T00:00:00.000Z"),
      },
    ],
    now,
  );
  assert.deepEqual(summary, { balance: "75", pendingBalance: "50", nextExpiration: null });
});

void test("the client loyalty read returns a derived point balance and serializes BigInt safely", async () => {
  const now = new Date("2026-10-20T12:00:00.000Z");
  const prisma = {
    loyaltyMembership: {
      findMany: () =>
        Promise.resolve([
          {
            id: "membership-1",
            status: "ACTIVE",
            enrolledAt: now,
            consentedAt: now,
            program: {
              code: "MANSA",
              name: "Mansa",
              status: "ACTIVE",
              termsVersion: "1",
              type: "POINTS",
            },
            pointEntries: [
              {
                id: "entry-1",
                amount: 42n,
                status: "POSTED",
                type: "EARN",
                createdAt: now,
                expiresAt: null,
              },
            ],
          },
        ]),
    },
  };
  const result = await new LoyaltyService(prisma as never).getMine("user-1");
  const [membership] = result.memberships;
  assert.ok(membership);
  assert.equal(membership.points.balance, "42");
  assert.equal(membership.history[0]?.amount, "42");
});

void test("loyalty enrollment requires an active same-country program and explicit consent when required", async () => {
  const database = {
    user: { findUnique: () => Promise.resolve({ countryCode: "ML" }) },
    loyaltyProgram: {
      findFirst: () =>
        Promise.resolve({ id: "program-1", requiresConsent: true, termsVersion: "v2" }),
    },
    loyaltyMembership: { upsert: () => Promise.resolve({ id: "membership-1", status: "ACTIVE" }) },
    loyaltyAudit: { create: () => Promise.resolve({}) },
    accessAudit: { create: () => Promise.resolve({}) },
  };
  const prisma = {
    ...database,
    $transaction: (callback: (transaction: typeof database) => Promise<unknown>) =>
      callback(database),
  };
  const service = new LoyaltyService(prisma as never);
  await assert.rejects(
    () => service.joinProgram("user-1", "program-1", false),
    /consent is required/,
  );
  const joined = await service.joinProgram("user-1", "program-1", true);
  assert.equal(joined.id, "membership-1");
});

void test("loyalty enrollment lists no programs when the client country is unknown", async () => {
  const prisma = { user: { findUnique: () => Promise.resolve({ countryCode: null }) } };
  const result = await new LoyaltyService(prisma as never).getAvailablePrograms("user-1");
  assert.deepEqual(result, { programs: [] });
});
