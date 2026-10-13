import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const migration = readFileSync(
  new URL(
    "../database/prisma/migrations/20261224000000_align_prisma_schema_metadata/migration.sql",
    import.meta.url,
  ),
  "utf8",
);
const schema = readFileSync(new URL("../database/prisma/schema.prisma", import.meta.url), "utf8");

void test("schema alignment adds missing objects without deleting data or weakening SQL constraints", () => {
  const statements = migration.replace(/--[^\n]*/g, "");
  assert.doesNotMatch(statements, /\b(?:DROP|DELETE|TRUNCATE|UPDATE|ALTER\s+TABLE)\b/i);
  assert.match(
    statements,
    /CREATE TYPE "P2pLimitDecision" AS ENUM \('ALLOW', 'REJECT', 'UNDER_REVIEW'\)/,
  );
  assert.match(statements, /CREATE INDEX IF NOT EXISTS "expense_shares_status_created_at_idx"/);
  assert.match(
    statements,
    /ALTER INDEX "payment_conversation_message_envelopes_recipient_device_key_id_"\s+RENAME TO "payment_conversation_message_envelopes_recipient_device_key_idx"/,
  );
});

void test("Prisma retains governed loyalty user references and database-generated defaults", () => {
  for (const model of ["LoyaltyProgram", "LoyaltyCouponRedemption", "LoyaltyRewardEvent"]) {
    const block = new RegExp(`model ${model} \\{([\\s\\S]*?)\\n\\}`).exec(schema)?.[1];
    assert.ok(block);
    assert.match(block, /@default\(dbgenerated\("gen_random_uuid\(\)"\)\)/);
    assert.match(block, /User\??\s+@relation\([^\n]+onDelete: Restrict/);
  }
  const event = /model LoyaltyRewardEvent \{([\s\S]*?)\n\}/.exec(schema)?.[1];
  assert.ok(event);
  assert.match(
    event,
    /membership\s+LoyaltyMembership\s+@relation\(fields: \[membershipId\], references: \[id\], onDelete: Restrict\)/,
  );
});
