/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260906000000_add_passkey_foundation/migration.sql",
  import.meta.url,
);

test("passkey credentials store public verification material and support independent revocation", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "passkey_credentials"/);
  assert.match(sql, /"credential_id" TEXT NOT NULL/);
  assert.match(sql, /"public_key" BYTEA NOT NULL/);
  assert.match(sql, /"counter" BIGINT NOT NULL DEFAULT 0/);
  assert.match(sql, /"revoked_at" TIMESTAMPTZ\(6\)/);
  assert.doesNotMatch(sql, /private_key|biometric|fingerprint/i);
});

test("WebAuthn challenges are session-bound, expiring and uniquely hashed", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "webauthn_challenges"/);
  assert.match(sql, /"session_id" UUID NOT NULL/);
  assert.match(sql, /"challenge_hash" CHAR\(64\) NOT NULL/);
  assert.match(sql, /UNIQUE INDEX "webauthn_challenges_challenge_hash_key"/);
  assert.match(sql, /"expires_at" > "created_at"/);
  assert.match(sql, /"consumed_at" IS NULL OR "consumed_at" >= "created_at"/);
});
