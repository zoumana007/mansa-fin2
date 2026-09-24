import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("address map pins have an explicit purpose without coordinate audit leakage", async () => {
  const [schema, service] = await Promise.all([
    readFile(new URL("../../../database/prisma/schema.prisma", import.meta.url), "utf8"),
    readFile(new URL("../src/profile/profile.service.ts", import.meta.url), "utf8"),
  ]);
  assert.match(schema, /model LocationPoint/);
  assert.match(schema, /purpose\s+String/);
  assert.match(schema, /precisionClass\s+String/);
  assert.match(service, /purpose: "ADDRESS_DELIVERY"/);
  assert.match(service, /locationUpdated: input\.location !== undefined/);
  assert.doesNotMatch(service, /details:\s*\{[^}]*latitude/s);
});
