import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("tontine foundation has a governed schema but no financial execution tables", async () => {
  const [schema, migration] = await Promise.all([
    readFile(new URL("../schema.prisma", import.meta.url), "utf8"),
    readFile(
      new URL("../migrations/20261121000000_add_tontine_foundation/migration.sql", import.meta.url),
      "utf8",
    ),
  ]);
  for (const model of ["Tontine", "TontineRuleVersion", "TontineMember", "TontineRound", "TontineDecision"])
    assert.match(schema, new RegExp(`model ${model} \\{`));
  assert.match(migration, /CREATE TABLE "tontines"/);
  assert.match(migration, /CREATE TABLE "tontine_rule_versions"/);
  assert.doesNotMatch(schema, /model TontineContribution \{/);
  assert.doesNotMatch(schema, /model TontinePayout \{/);
});
