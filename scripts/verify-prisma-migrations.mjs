import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repositoryRoot = new URL("../", import.meta.url);
const prismaExecutable = new URL(
  process.platform === "win32" ? "node_modules/.bin/prisma.cmd" : "node_modules/.bin/prisma",
  repositoryRoot,
);
const shadowDatabaseUrl = process.env.SHADOW_DATABASE_URL;

if (shadowDatabaseUrl === undefined || shadowDatabaseUrl.length === 0) {
  if (process.env.CI === "true") {
    throw new Error(
      "SHADOW_DATABASE_URL is required in CI to verify that Prisma migrations match the schema.",
    );
  }

  console.warn(
    "Skipping Prisma migration consistency check locally: set SHADOW_DATABASE_URL to a dedicated empty PostgreSQL database.",
  );
  process.exit(0);
}

assert.notEqual(
  process.env.DATABASE_URL,
  shadowDatabaseUrl,
  "DATABASE_URL and SHADOW_DATABASE_URL must never reference the same database.",
);

const result = spawnSync(
  fileURLToPath(prismaExecutable),
  [
    "migrate",
    "diff",
    "--from-migrations",
    "database/prisma/migrations",
    "--to-schema",
    "database/prisma/schema.prisma",
    "--exit-code",
  ],
  {
    cwd: fileURLToPath(repositoryRoot),
    encoding: "utf8",
    env: process.env,
  },
);

assert.equal(result.status, 0, result.stderr || result.stdout);
