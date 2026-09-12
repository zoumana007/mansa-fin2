import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260927000000_add_verification_challenges/migration.sql",
  import.meta.url,
);

void test("verification challenges protect OTP material and preserve delivery metadata safely", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "verification_challenges"/);
  assert.match(sql, /"challenge_hash" CHAR\(64\) NOT NULL/);
  assert.match(sql, /"contact_hash" CHAR\(64\) NOT NULL/);
  assert.match(sql, /"provider_reference_hash" CHAR\(64\)/);
  assert.match(sql, /max_attempts/);
  assert.match(sql, /resend_available_at/);
  assert.match(sql, /verification_challenges_attempts_check/);
  assert.doesNotMatch(sql, /otp_code|phone_number|provider_secret/i);
});
