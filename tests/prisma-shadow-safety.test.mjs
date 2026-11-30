import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { assertIsolatedShadowDatabase } from "../scripts/prisma-shadow-safety.mjs";

const application = "postgresql://app:private-secret@localhost:5432/mansa?schema=public";

void test("same database is refused despite credentials, schema, protocol and encoding differences", () => {
  for (const shadow of [
    application,
    "postgres://reviewer:different-secret@localhost/mansa?schema=shadow",
    "postgresql://reviewer@LOCALHOST.:5432/%6dansa?sslmode=require",
    "postgresql://reviewer@127.0.0.1/mansa",
    "postgresql://reviewer@[::1]/mansa",
  ])
    assert.throws(() => {
      assertIsolatedShadowDatabase(application, shadow);
    }, /same PostgreSQL database/);
});

void test("distinct database names and ports remain permitted", () => {
  assertIsolatedShadowDatabase(application, "postgresql://reviewer@localhost/mansa_shadow");
  assertIsolatedShadowDatabase(application, "postgresql://reviewer@localhost:55439/mansa");
  assertIsolatedShadowDatabase(undefined, "postgresql://reviewer@localhost/mansa_shadow");
});

void test("invalid and ambiguous targets fail closed without revealing credentials", () => {
  for (const shadow of [
    "not-a-url-private-secret",
    "https://localhost/mansa_shadow",
    "postgresql://reviewer@localhost/",
    "postgresql://reviewer@localhost/%ZZ",
    "postgresql://reviewer@localhost/mansa/other",
    "postgresql://reviewer@localhost/mansa%00",
    "postgresql://reviewer@localhost/mansa_shadow#fragment",
    ...["host", "hostaddr", "port", "dbname", "database", "service", "options", "HOST"].map(
      (key) => `postgresql://reviewer:private-secret@localhost/mansa_shadow?${key}=override`,
    ),
  ])
    assert.throws(
      () => {
        assertIsolatedShadowDatabase(application, shadow);
      },
      (error) => {
        assert.ok(error instanceof Error);
        assert.doesNotMatch(error.message, /private-secret|reviewer|postgresql:\/\//);
        return true;
      },
    );
  assert.throws(() => {
    assertIsolatedShadowDatabase("invalid", "postgresql://reviewer@localhost/mansa_shadow");
  });
});

void test("migration command stops before invoking Prisma for equivalent targets", () => {
  const result = spawnSync(process.execPath, ["scripts/verify-prisma-migrations.mjs"], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8",
    env: {
      ...process.env,
      DATABASE_URL: application,
      SHADOW_DATABASE_URL: "postgres://other@127.0.0.1/mansa?schema=shadow",
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /same PostgreSQL database/);
  assert.doesNotMatch(result.stderr, /private-secret|ENOENT|Cannot find module/);
});
