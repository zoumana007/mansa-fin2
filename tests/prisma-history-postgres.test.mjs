import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import { isolatedPostgres } from "./support/isolated-postgres.mjs";

void test(
  "complete migration history deploys twice, matches Prisma globally and supports real Tontine Ledger integration",
  {
    skip: process.env.RUN_PRISMA_HISTORY_POSTGRES_TEST !== "1",
    timeout: 180_000,
  },
  (t) => {
    const native = spawnSync(process.execPath, ["-e", "require('argon2')"], {
      cwd: new URL("../apps/api-gateway/", import.meta.url),
      encoding: "utf8",
      timeout: 10_000,
    });
    assert.equal(
      native.status,
      0,
      "Argon2 native build required: pnpm --filter @mansa/api-gateway rebuild argon2",
    );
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
    // Cross-runtime parity: SQL guard must enforce exact tie-breaking, not merely balance.
    /** @type {Array<[number, Array<{allocationBps: number, amount: string}>, boolean]>} */
    const roundingCases = [
      [
        9560,
        [
          { allocationBps: 3333, amount: "3187" },
          { allocationBps: 3333, amount: "3186" },
          { allocationBps: 3334, amount: "3187" },
        ],
        true,
      ],
      [
        9560,
        [
          { allocationBps: 3333, amount: "3186" },
          { allocationBps: 3333, amount: "3186" },
          { allocationBps: 3334, amount: "3188" },
        ],
        false,
      ],
      [
        3,
        [
          { allocationBps: 5000, amount: "2" },
          { allocationBps: 5000, amount: "1" },
        ],
        true,
      ],
      [
        3,
        [
          { allocationBps: 5000, amount: "1" },
          { allocationBps: 5000, amount: "2" },
        ],
        false,
      ],
    ];
    for (const [net, allocations, valid] of roundingCases) {
      assert.match(
        database.sql(
          `SELECT tontine_largest_remainder_valid(${String(net)}, '${JSON.stringify(allocations)}'::jsonb);`,
        ),
        valid ? /\bt\b/ : /\bf\b/,
      );
    }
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
    const alignment = readFileSync(
      new URL(
        "../database/prisma/migrations/20261224000000_align_prisma_schema_metadata/migration.sql",
        import.meta.url,
      ),
      "utf8",
    );
    database.sql(alignment);
    database.sql(alignment);
    assert.match(
      database.sql(
        "SELECT count(*) FROM pg_constraint WHERE conname IN ('loyalty_coupon_redemptions_user_id_fkey','loyalty_programs_activated_by_user_id_fkey','loyalty_programs_created_by_user_id_fkey','loyalty_programs_reviewed_by_user_id_fkey','loyalty_reward_events_membership_id_fkey','loyalty_reward_events_user_id_fkey') AND contype='f';",
      ),
      /\n\s*6\s*\n/,
    );
    prisma([
      "migrate",
      "diff",
      "--from-config-datasource",
      "--to-schema",
      "database/prisma/schema.prisma",
      "--script",
      "--exit-code",
    ]);
    // Replay the same complete migration history in the separate disposable shadow database.
    prisma([
      "migrate",
      "diff",
      "--from-migrations",
      "database/prisma/migrations",
      "--to-schema",
      "database/prisma/schema.prisma",
      "--exit-code",
    ]);
    /** @type {NodeJS.ProcessEnv} */
    const childEnv = { ...env, RUN_TONTINE_PRISMA_INTEGRATION: "1" };
    delete childEnv.NODE_TEST_CONTEXT;
    const integration = spawnSync(
      process.execPath,
      [
        "--import",
        "tsx",
        "--test",
        "--test-concurrency=1",
        "--test-reporter=spec",
        "test-pilot/tontine-postgres.spec.ts",
        "test-pilot/ledger-precision-postgres.spec.ts",
      ],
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
    assert.match(integration.stdout, /pass 2/);
    const compile = spawnSync(
      process.execPath,
      [
        "../../node_modules/typescript/bin/tsc",
        "--project",
        "tsconfig.pilot.json",
        "--incremental",
        "--tsBuildInfoFile",
        ".pilot-dist/tsconfig.tsbuildinfo",
      ],
      {
        cwd: new URL("../apps/api-gateway/", import.meta.url),
        encoding: "utf8",
        timeout: 120_000,
      },
    );
    assert.equal(compile.error, undefined);
    assert.equal(compile.status, 0, compile.stdout + compile.stderr);
    const pdfAssets = new URL(
      "../apps/api-gateway/.pilot-dist/src/financial-document/assets/",
      import.meta.url,
    );
    mkdirSync(pdfAssets, { recursive: true });
    cpSync(
      new URL("../apps/api-gateway/src/financial-document/assets/", import.meta.url),
      pdfAssets,
      { recursive: true },
    );
    const http = spawnSync(
      process.execPath,
      ["--test", "--test-reporter=spec", ".pilot-dist/test-pilot/tontine-http.spec.js"],
      {
        cwd: new URL("../apps/api-gateway/", import.meta.url),
        encoding: "utf8",
        timeout: 90_000,
        env: {
          ...childEnv,
          RUN_TONTINE_HTTP_INTEGRATION: "1",
          ACCESS_TOKEN_SECRET: randomBytes(32).toString("hex"),
          TOKEN_HASH_SECRET: randomBytes(32).toString("hex"),
          WEBAUTHN_ORIGIN: "http://localhost",
          WEBAUTHN_RP_ID: "localhost",
          PORT: "3000",
          TONTINE_REFUND_AUTOMATION_ENABLED: "false",
          TONTINE_COMPLETION_AUTOMATION_ENABLED: "false",
        },
      },
    );
    assert.equal(http.error, undefined);
    assert.equal(http.status, 0, http.stderr + http.stdout);
    assert.match(http.stdout, /pass 1/);
  },
);
