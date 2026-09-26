import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { ConflictException } from "@nestjs/common";
import { SubscriptionGovernanceService } from "../src/subscription/subscription-governance.service.js";

const migration = new URL(
  "../../../database/prisma/migrations/20261106000000_add_subscription_plan_countries/migration.sql",
  import.meta.url,
);

void test("subscription plan country availability is explicit and additive", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "subscription_plan_countries"/);
  assert.match(sql, /"enabled" BOOLEAN NOT NULL DEFAULT false/);
  assert.doesNotMatch(sql, /DELETE FROM|TRUNCATE|DROP TABLE/i);
});

void test("a draft plan cannot be published in a country", async () => {
  const service = new SubscriptionGovernanceService(
    {
      subscriptionPlan: { findUnique: () => Promise.resolve({ id: "plan-id", status: "DRAFT" }) },
    } as never,
  );
  await assert.rejects(
    service.setCountryAvailability("spl_test", "ML", true),
    (error: unknown) => error instanceof ConflictException,
  );
});

void test("only a draft subscription invoice can be issued", async () => {
  const service = new SubscriptionGovernanceService(
    {
      subscriptionInvoice: { updateMany: () => Promise.resolve({ count: 0 }) },
    } as never,
  );
  await assert.rejects(
    service.issueInvoice("inv_final"),
    (error: unknown) => error instanceof ConflictException,
  );
});
