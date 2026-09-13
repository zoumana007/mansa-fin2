import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260929000000_add_verification_idempotency_attempts/migration.sql",
  import.meta.url,
);

void test("verification requests are durable, idempotent and OTP-free", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /client_request_id/);
  assert.match(sql, /request_fingerprint/);
  assert.match(sql, /CREATE TABLE "verification_attempts"/);
  assert.match(sql, /verification_request_id/);
  assert.match(sql, /verification_attempts_verification_challenge_id_verification_request_id_key/);
  assert.doesNotMatch(sql, /otp_code|raw_code|phone_number/i);
});
