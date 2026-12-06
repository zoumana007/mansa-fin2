import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

void test(
  "published deadlines and reminder policy agree with persisted requests, activity and notifications",
  {
    skip: process.env.RUN_REQUEST_POLICY_POSTGRES_TEST !== "1",
    timeout: 180_000,
  },
  (t) => {
    const db = isolatedPostgres(t);
    db.sql('CREATE DATABASE "mansa_request_policy_shadow"');
    const shadowUrl = new URL(db.databaseUrl);
    shadowUrl.pathname = "/mansa_request_policy_shadow";
    const env = {
      ...process.env,
      DATABASE_URL: db.databaseUrl,
      SHADOW_DATABASE_URL: shadowUrl.toString(),
      REQUEST_POLICY_TEST_URL: db.databaseUrl,
      PRISMA_HIDE_UPDATE_MESSAGE: "1",
    };
    const migrate = spawnSync(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      {
        cwd: new URL("../", import.meta.url),
        env,
        encoding: "utf8",
        timeout: 100_000,
      },
    );
    assert.equal(migrate.status, 0, migrate.stdout + migrate.stderr);
    const qualification = spawnSync(
      process.execPath,
      ["--import", "tsx", "test/support/request-policy-postgres.ts"],
      {
        cwd: new URL("../apps/api-gateway/", import.meta.url),
        env,
        encoding: "utf8",
        timeout: 45_000,
      },
    );
    assert.equal(qualification.status, 0, qualification.stdout + qualification.stderr);
  },
);
