/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("all internal Ledger routes require MFA in addition to fine-grained permissions", async () => {
  const controller = await readFile(
    new URL("../src/ledger/ledger.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(controller, /@Controller\("v1\/ledger"\)\s*@RequireMfa\(\)/);
  assert.equal((controller.match(/@RequirePermissions\(/g) ?? []).length, 8);
});
