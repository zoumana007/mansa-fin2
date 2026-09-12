import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migration = new URL(
  "../../../database/prisma/migrations/20260922000000_add_financial_document_foundation/migration.sql",
  import.meta.url,
);

void test("financial documents separate metadata, immutable audit and versioned artifacts", async () => {
  const sql = await readFile(migration, "utf8");
  assert.match(sql, /CREATE TABLE "financial_documents"/);
  assert.match(sql, /CREATE TABLE "financial_document_versions"/);
  assert.match(sql, /artifact_storage_key/);
  assert.match(sql, /financial_document_audit_immutable/);
});
