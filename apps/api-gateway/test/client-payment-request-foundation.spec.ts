import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260908010000_add_client_payment_requests/migration.sql",
  import.meta.url,
);

void test("client payment requests are additive, positive and auditable", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "client_payment_requests"/);
  assert.match(sql, /ClientPaymentRequestStatus/);
  assert.match(sql, /client_payment_requests_amount_positive/);
  assert.match(sql, /client_payment_request_audit_immutable/);
  assert.match(sql, /accepted_payment_id/);
  assert.match(sql, /client_payment_requests_max_uses_positive/);
});
