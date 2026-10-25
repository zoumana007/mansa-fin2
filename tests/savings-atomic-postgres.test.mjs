import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

void test(
  "savings decisions and worker claims survive real PostgreSQL races and rollbacks",
  {
    skip: process.env.RUN_SAVINGS_ATOMIC_POSTGRES_TEST !== "1",
    timeout: 60000,
  },
  (t) => {
    const db = isolatedPostgres(t);
    const result = spawnSync(
      process.execPath,
      ["--import", "tsx", "test/support/savings-atomic-postgres.ts"],
      {
        cwd: new URL("../apps/api-gateway/", import.meta.url),
        env: { ...process.env, SAVINGS_ATOMIC_TEST_URL: db.databaseUrl },
        encoding: "utf8",
        timeout: 45000,
      },
    );
    assert.equal(result.status, 0, result.stdout + result.stderr);
  },
);
