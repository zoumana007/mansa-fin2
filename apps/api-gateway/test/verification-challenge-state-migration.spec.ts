import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260928000000_align_verification_challenge_state_machine/migration.sql",
  import.meta.url,
);

void test("verification challenge states follow the canonical server state machine", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /RENAME VALUE 'PENDING' TO 'CREATED'/);
  assert.match(sql, /RENAME VALUE 'BLOCKED' TO 'LOCKED'/);
  assert.match(sql, /ADD VALUE 'DISPATCHING'/);
  assert.match(sql, /ADD VALUE 'SENT'/);
  assert.match(sql, /ADD VALUE 'DELIVERED'/);
  assert.match(sql, /ADD VALUE 'VERIFYING'/);
  assert.match(sql, /ADD VALUE 'DELIVERY_FAILED'/);
  assert.match(sql, /ADD VALUE 'BLOCKED_BY_POLICY'/);
});
