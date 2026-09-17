import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (relativePath: string) =>
  readFileSync(new URL(`../src/${relativePath}`, import.meta.url), "utf8");

void test("every runtime-only client controller declares an access policy", () => {
  for (const file of [
    "agent/client-cash.controller.ts",
    "cards/cards.controller.ts",
    "jini/jini.controller.ts",
    "mansa-plus/mansa-plus.controller.ts",
    "services/services.controller.ts",
  ]) {
    assert.match(source(file), /@RequireAuthenticated\(\)/, file);
  }
});

void test("session revocation validates its identifier before database access", () => {
  assert.match(
    source("identity/session-access.controller.ts"),
    /@Param\("sessionId",\s*new ParseUUIDPipe\(\)\)/,
  );
});
