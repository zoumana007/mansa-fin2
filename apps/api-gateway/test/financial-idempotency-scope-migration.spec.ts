/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20260822010000_scope_financial_idempotency_by_actor/migration.sql",
  import.meta.url,
);

test("financial idempotency keys are scoped by their authenticated actor", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  assert.match(
    migration,
    /ON "payments"\("environment", "initiated_by_user_id", "idempotency_key"\)/,
  );
  assert.match(
    migration,
    /ON "transfers"\("environment", "initiated_by_user_id", "idempotency_key"\)/,
  );
  assert.match(
    migration,
    /ON "ledger_transactions"\("environment", "created_by_user_id", "idempotency_key"\)/,
  );
});

test("legacy global idempotency constraints are replaced without changing financial data", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  assert.equal((migration.match(/DROP INDEX/g) ?? []).length, 3);
  assert.ok(
    migration.indexOf("CREATE UNIQUE INDEX") < migration.indexOf("DROP INDEX"),
    "owner-scoped constraints must exist before legacy constraints are removed",
  );
  assert.doesNotMatch(migration, /(?:DELETE FROM|DROP TABLE|DROP COLUMN|TRUNCATE)/);
});
