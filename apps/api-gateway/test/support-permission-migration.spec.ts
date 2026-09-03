import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";

void test("support permission IDs do not collide with earlier migrations", async () => {
  const root = new URL("../../../database/prisma/migrations/", import.meta.url);
  const supportName = "20260903050000_add_support_ticket_foundation";
  const support = await readFile(new URL(`${supportName}/migration.sql`, root), "utf8");
  const matches = support.matchAll(/'([a-f0-9-]{36})','support\.self\.(create|read|reply)'/g);
  const ids = [...matches].map((match) => match[1]);
  assert.equal(ids.length, 3);
  assert.equal(new Set(ids).size, 3);
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory() || entry.name >= supportName) continue;
    const sql = await readFile(new URL(`${entry.name}/migration.sql`, root), "utf8");
    for (const id of ids) {
      assert.ok(id !== undefined);
      assert.equal(
        sql.includes(id),
        false,
        `Support permission ${id} already used in ${entry.name}`,
      );
    }
  }
});
