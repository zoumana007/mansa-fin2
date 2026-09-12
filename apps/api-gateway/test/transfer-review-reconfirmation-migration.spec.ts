import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260925000000_link_reviewed_transfer_reconfirmation/migration.sql",
  import.meta.url,
);

void test("review reconfirmation links exactly one replacement transfer", async () => {
  const sql = await readFile(migration, "utf8");

  assert.match(sql, /reviewed_transfer_id/);
  assert.match(sql, /CREATE UNIQUE INDEX/);
  assert.match(sql, /FOREIGN KEY/);
  assert.match(sql, /ON DELETE RESTRICT/);
});
