/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("privacy requests are owner scoped, idempotent and immutably audited", async () => {
  const sql = await readFile(
    new URL(
      "../../../database/prisma/migrations/20261016000000_add_privacy_request_foundation/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.match(sql, /CREATE TABLE "privacy_requests"/);
  assert.match(sql, /subject_user_id_idempotency_key_key/);
  assert.match(sql, /privacy_requests_terminal_timestamps/);
  assert.match(sql, /CREATE TABLE "privacy_request_audits"/);
  assert.match(sql, /privacy_request_audit_immutable/);
  assert.doesNotMatch(sql, /ON DELETE CASCADE/);
});
