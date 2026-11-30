import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

void test(
  "savings replay and empty-vault closure use real Prisma and Ledger on isolated PostgreSQL",
  {
    skip: process.env.RUN_SAVINGS_LIFECYCLE_POSTGRES_TEST !== "1",
    timeout: 120000,
  },
  (t) => {
    const db = isolatedPostgres(t);
    db.sql("CREATE DATABASE savings_lifecycle_shadow");
    const shadow = new URL(db.databaseUrl);
    shadow.pathname = "/savings_lifecycle_shadow";
    // Replay the real SQL guards, including non-SAVINGS uniqueness. db push is
    // insufficient: the project's custom indexes/triggers are migration-owned.
    const schema = spawnSync(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      {
        cwd: new URL("../", import.meta.url),
        env: {
          ...process.env,
          DATABASE_URL: db.databaseUrl,
          // Reproduce the technical pilot: migrate deploy must not need a shadow target.
          SHADOW_DATABASE_URL: "",
        },
        encoding: "utf8",
        timeout: 60000,
      },
    );
    assert.equal(schema.status, 0, schema.stdout + schema.stderr);
    const parity = spawnSync(
      process.execPath,
      [
        "node_modules/prisma/build/index.js",
        "migrate",
        "diff",
        "--from-config-datasource",
        "--to-schema",
        "database/prisma/schema.prisma",
        "--exit-code",
      ],
      {
        cwd: new URL("../", import.meta.url),
        env: {
          ...process.env,
          DATABASE_URL: db.databaseUrl,
          SHADOW_DATABASE_URL: shadow.toString(),
        },
        encoding: "utf8",
        timeout: 60000,
      },
    );
    assert.equal(parity.status, 0, parity.stdout + parity.stderr);
    const run = spawnSync(
      process.execPath,
      ["--import", "tsx", "test/support/savings-lifecycle-postgres.ts"],
      {
        cwd: new URL("../apps/api-gateway/", import.meta.url),
        env: { ...process.env, SAVINGS_LIFECYCLE_TEST_URL: db.databaseUrl },
        encoding: "utf8",
        timeout: 50000,
      },
    );
    assert.equal(run.status, 0, run.stdout + run.stderr);
  },
);
