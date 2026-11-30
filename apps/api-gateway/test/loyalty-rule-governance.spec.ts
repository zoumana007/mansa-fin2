import assert from "node:assert/strict";
import test from "node:test";

import { LoyaltyRuleGovernanceService } from "../src/loyalty/loyalty-rule-governance.service.js";

const rule = { id: "rule-1", programId: "program-1", status: "REVIEW" };
const version = {
  id: "version-1",
  ruleId: "rule-1",
  status: "REVIEW",
  createdByUserId: "maker",
  validFrom: null,
  rule,
};

void test("reward rule governance prevents a maker from reviewing their own version", async () => {
  const prisma = { loyaltyRewardRuleVersion: { findUnique: () => Promise.resolve(version) } };
  const service = new LoyaltyRuleGovernanceService(prisma as never);
  await assert.rejects(
    () => service.review("version-1", "maker", "Independent review"),
    /maker cannot review/,
  );
});

void test("reward rule activation is rejected when its program is not active", async () => {
  const scheduled = { ...version, status: "SCHEDULED", createdByUserId: "maker" };
  const database = {
    loyaltyRewardRuleVersion: {
      findUnique: () => Promise.resolve(scheduled),
      updateMany: () => Promise.resolve({ count: 1 }),
    },
    loyaltyProgram: { findUnique: () => Promise.resolve({ id: "program-1", status: "PAUSED" }) },
  };
  const prisma = {
    ...database,
    $transaction: (callback: (transaction: typeof database) => Promise<unknown>) =>
      callback(database),
  };
  const service = new LoyaltyRuleGovernanceService(prisma as never);
  await assert.rejects(
    () => service.activate("version-1", "approver", "Approve rule"),
    /active program/,
  );
});
