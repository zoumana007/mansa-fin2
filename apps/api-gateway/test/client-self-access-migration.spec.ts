/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const migrationUrl = new URL(
  "../../../database/prisma/migrations/20261017000000_add_client_self_access_role/migration.sql",
  import.meta.url,
);

test("client registration role grants only the explicit self-service allow-list", async () => {
  const migration = await readFile(migrationUrl, "utf8");

  assert.match(migration, /CLIENT_SELF_SERVICE/);
  assert.match(migration, /'wallet\.self\.read'/);
  assert.match(migration, /'profile\.self\.read'/);
  assert.match(migration, /'transfer\.self\.create'/);
  assert.match(migration, /"scope_type"[\s\S]*'SELF'/);
  assert.doesNotMatch(migration, /'wallet\.read'/);
  assert.doesNotMatch(migration, /'rbac\./);
  assert.doesNotMatch(migration, /'agent\./);
  assert.doesNotMatch(migration, /'merchant\./);
  assert.doesNotMatch(migration, /'pay\./);
});
