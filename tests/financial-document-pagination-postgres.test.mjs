import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

void test(
  "document pagination retains PostgreSQL microseconds and owner boundaries",
  {
    skip: process.env.RUN_DOCUMENT_PAGINATION_POSTGRES_TEST !== "1",
    timeout: 60_000,
  },
  (t) => {
    const db = isolatedPostgres(t);
    db.sql(`CREATE TABLE financial_documents(id uuid PRIMARY KEY, user_id uuid, created_at timestamptz(6) NOT NULL);
    INSERT INTO financial_documents
    SELECT ('11111111-1111-4111-8111-' || lpad(n::text,12,'0'))::uuid,
      '22222222-2222-4222-8222-222222222222'::uuid,
      CASE WHEN n < 70 THEN '2026-10-01 12:00:00.123456+00'::timestamptz
      ELSE '2026-10-01 12:00:00.123789+00'::timestamptz END
    FROM generate_series(0,136) AS n;
    INSERT INTO financial_documents VALUES('99999999-9999-4999-8999-999999999999','33333333-3333-4333-8333-333333333333',now());`);
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "test/support/financial-document-pagination-postgres.ts"],
      {
        cwd: new URL("../apps/api-gateway/", import.meta.url),
        env: { ...process.env, DOCUMENT_PAGINATION_TEST_URL: db.databaseUrl },
        encoding: "utf8",
        timeout: 40_000,
      },
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
  },
);
