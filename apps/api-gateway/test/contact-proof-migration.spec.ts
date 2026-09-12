import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260926000000_add_contact_proof_foundation/migration.sql",
  import.meta.url,
);

void test("contact proofs store protected contact references with immutable audit", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /contact_hash.*CHAR\(64\)/);
  assert.match(sql, /masked_contact/);
  assert.doesNotMatch(sql, /phone_number|otp_code|otp_hash/i);
  assert.match(sql, /one_active_contact_key/);
  assert.match(sql, /contact_proof_audit_immutable/);
});
