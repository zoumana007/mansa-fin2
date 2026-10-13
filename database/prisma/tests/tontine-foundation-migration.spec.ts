import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("tontine foundation remains governed and separates financial execution into additive migrations", async () => {
  const [schema, migration] = await Promise.all([
    readFile(new URL("../schema.prisma", import.meta.url), "utf8"),
    readFile(
      new URL("../migrations/20261121000000_add_tontine_foundation/migration.sql", import.meta.url),
      "utf8",
    ),
  ]);
  for (const model of [
    "Tontine",
    "TontineRuleVersion",
    "TontineMember",
    "TontineRound",
    "TontineDecision",
  ])
    assert.match(schema, new RegExp(`model ${model} \\{`));
  assert.match(migration, /CREATE TABLE "tontines"/);
  assert.match(migration, /CREATE TABLE "tontine_rule_versions"/);
  assert.match(
    schema,
    /rotationMethod TontineRotationMethod @default\(FIXED_ORDER\) @map\("rotation_method"\)/,
  );
  assert.match(schema, /@@index\(\[beneficiaryParticipationShareId\]\)/);
  assert.match(schema, /@@index\(\[status, expiresAt\]\)/);
  // Only the original foundation excludes execution tables, not the current schema.
  assert.doesNotMatch(migration, /CREATE TABLE "tontine_contributions"/);
  assert.doesNotMatch(migration, /CREATE TABLE "tontine_payouts"/);
});

void test("current Tontine financial models retain their distinct additive table migrations", async () => {
  const schema = await readFile(new URL("../schema.prisma", import.meta.url), "utf8");
  const mappings = [
    ["TontineContribution", "tontine_contributions", "20261124000000_add_tontine_contributions"],
    [
      "TontineParticipationShare",
      "tontine_participation_shares",
      "20261207000000_add_tontine_participation_shares",
    ],
    [
      "TontineParticipationShareHolder",
      "tontine_participation_share_holders",
      "20261207000000_add_tontine_participation_shares",
    ],
    ["TontinePayout", "tontine_payouts", "20261213000000_add_tontine_payout_execution"],
    [
      "TontineRefundInstruction",
      "tontine_refund_instructions",
      "20261215000000_add_tontine_refund_instructions",
    ],
    [
      "TontineRefundSettlement",
      "tontine_refund_settlements",
      "20261216000000_add_tontine_refund_settlements",
    ],
    [
      "TontineDeferredRoundApplication",
      "tontine_deferred_round_applications",
      "20261221000000_add_tontine_deferred_round_applications",
    ],
    [
      "TontineReducedPayoutPreparation",
      "tontine_reduced_payout_preparations",
      "20261222000000_add_tontine_reduced_payout_preparations",
    ],
    [
      "TontineReducedPayoutSettlement",
      "tontine_reduced_payout_settlements",
      "20261223000000_add_tontine_reduced_payout_settlements",
    ],
  ] as const;
  for (const [model, table, directory] of mappings) {
    const modelBlock = new RegExp(`model ${model} \\{([\\s\\S]*?)\\n\\}`).exec(schema);
    assert.ok(modelBlock, `Missing model ${model}`);
    assert.ok(modelBlock[1]?.includes(`@@map("${table}")`), `Wrong table for ${model}`);
    const migration = await readFile(
      new URL(`../migrations/${directory}/migration.sql`, import.meta.url),
      "utf8",
    );
    assert.ok(migration.includes(`CREATE TABLE "${table}"`), `Missing additive table ${table}`);
  }
});
