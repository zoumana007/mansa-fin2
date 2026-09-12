import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260923000000_add_transfer_pending_confirmation/migration.sql",
  import.meta.url,
);

void test("reviewed transfers require an explicit client confirmation state", async () => {
  assert.match(await readFile(migration, "utf8"), /PENDING_CONFIRMATION/);
});
