import assert from "node:assert/strict";
import test from "node:test";

import { LoyaltyGovernanceService } from "../src/loyalty/loyalty-governance.service.js";

const program = {
  id: "program-1",
  code: "MANSA",
  countryCode: "ML",
  name: "Mansa",
  type: "POINTS",
  status: "REVIEW",
  requiresConsent: false,
  termsVersion: "1",
  validFrom: null,
  validUntil: null,
  createdByUserId: "maker",
  reviewedByUserId: null,
  activatedByUserId: null,
};

void test("loyalty governance prevents a program maker from reviewing their own program", async () => {
  const prisma = {
    loyaltyProgram: { findUnique: () => Promise.resolve(program) },
  };
  const service = new LoyaltyGovernanceService(prisma as never);
  await assert.rejects(
    () => service.review("program-1", "maker", "Independent review"),
    /maker cannot review/,
  );
});

void test("loyalty governance activates only a reviewed scheduled program and records both audits", async () => {
  const active = { ...program, status: "SCHEDULED" };
  const events: string[] = [];
  const database = {
    loyaltyProgram: {
      findUnique: () => Promise.resolve(active),
      updateMany: ({ data }: { data: { status: string } }) => {
        events.push(`status:${data.status}`);
        return Promise.resolve({ count: 1 });
      },
    },
    loyaltyAudit: {
      create: () => {
        events.push("loyalty-audit");
        return Promise.resolve({});
      },
    },
    accessAudit: {
      create: () => {
        events.push("access-audit");
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    ...database,
    $transaction: (callback: (transaction: typeof database) => Promise<unknown>) =>
      callback(database),
  };
  const result = await new LoyaltyGovernanceService(prisma as never).activate(
    "program-1",
    "approver",
    "Validated program",
  );
  assert.equal((result as { id: string }).id, "program-1");
  assert.deepEqual(events, ["status:ACTIVE", "loyalty-audit", "access-audit"]);
});
