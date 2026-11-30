/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("privacy self-service creation and cancellation require MFA and preserve ownership", async () => {
  const [controller, service] = await Promise.all([
    readFile(new URL("../src/privacy/privacy-request.controller.ts", import.meta.url), "utf8"),
    readFile(new URL("../src/privacy/privacy-request.service.ts", import.meta.url), "utf8"),
  ]);
  assert.equal((controller.match(/@RequireMfa\(\)/g) ?? []).length, 2);
  assert.match(controller, /ParseUUIDPipe/);
  assert.match(service, /subjectUserId: userId/);
  assert.match(service, /requestHash/);
  assert.match(service, /privacy\.request\.created_mfa_verified/);
  assert.match(service, /status: "VERIFIED",\s+version: expectedVersion/);
  assert.doesNotMatch(service, /ledgerEntry|ledgerTransaction/);
});
