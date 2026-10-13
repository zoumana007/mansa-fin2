import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

void test(
  "complete migration history deploys twice and supports real Tontine Prisma and Ledger integration",
  {
    skip: process.env.RUN_PRISMA_HISTORY_POSTGRES_TEST !== "1",
    timeout: 180_000,
  },
  (t) => {
    const database = isolatedPostgres(t);
    database.sql('CREATE DATABASE "mansa_history_shadow";');
    const shadowUrl = new URL(database.databaseUrl);
    shadowUrl.pathname = "/mansa_history_shadow";
    // Override both database targets; dotenv never selects the user's database for this test.
    const env = {
      ...process.env,
      DATABASE_URL: database.databaseUrl,
      SHADOW_DATABASE_URL: shadowUrl.toString(),
      PRISMA_HIDE_UPDATE_MESSAGE: "1",
    };
    /** @param {string[]} args */
    const prisma = (args) => {
      const result = spawnSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], {
        cwd: new URL("../", import.meta.url),
        env,
        encoding: "utf8",
        timeout: 120_000,
        maxBuffer: 10 * 1024 * 1024,
      });
      assert.equal(result.error, undefined);
      assert.equal(result.status, 0, result.stderr + result.stdout);
      return result.stdout;
    };
    prisma(["migrate", "deploy"]);
    const expected = readdirSync(new URL("../database/prisma/migrations/", import.meta.url), {
      withFileTypes: true,
    }).filter((entry) => entry.isDirectory()).length;
    assert.equal(
      Number(
        /\n\s*(\d+)\s*\n/.exec(
          database.sql(
            'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;',
          ),
        )?.[1],
      ),
      expected,
    );
    prisma(["migrate", "deploy"]);
    assert.equal(
      Number(
        /\n\s*(\d+)\s*\n/.exec(database.sql('SELECT count(*) FROM "_prisma_migrations";'))?.[1],
      ),
      expected,
    );
    /** @type {NodeJS.ProcessEnv} */
    const childEnv = { ...env, RUN_TONTINE_PRISMA_INTEGRATION: "1" };
    delete childEnv.NODE_TEST_CONTEXT;
    const integration = spawnSync(
      process.execPath,
      ["--import", "tsx", "--test", "--test-reporter=spec", "test-pilot/tontine-postgres.spec.ts"],
      {
        cwd: new URL("../apps/api-gateway/", import.meta.url),
        env: childEnv,
        encoding: "utf8",
        timeout: 60_000,
        maxBuffer: 10 * 1024 * 1024,
      },
    );
    assert.equal(integration.error, undefined);
    assert.equal(integration.status, 0, integration.stderr + integration.stdout);
    assert.match(integration.stdout, /pass 1/);
  },
);
