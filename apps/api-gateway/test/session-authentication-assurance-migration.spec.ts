/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260905000000_add_session_authentication_assurance/migration.sql",
  import.meta.url,
);

test("session authentication assurance migration is additive and defaults to password", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TYPE "AuthenticationAssuranceLevel"/);
  assert.match(sql, /ADD COLUMN "authentication_assurance"/);
  assert.match(sql, /NOT NULL DEFAULT 'PASSWORD'/);
  assert.match(sql, /ADD COLUMN "mfa_verified_at" TIMESTAMPTZ\(6\)/);
  assert.doesNotMatch(sql, /DROP\s+(TABLE|COLUMN|TYPE)/i);
});
