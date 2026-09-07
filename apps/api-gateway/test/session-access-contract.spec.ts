/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const source = (path: string) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");

test("self access context is authenticated but does not require a pre-existing permission", async () => {
  const controller = await source("identity/session-access.controller.ts");
  assert.match(controller, /@Get\("me"\)/);
  assert.match(controller, /@RequireAuthenticated\(\)/);
  assert.doesNotMatch(controller, /@Public\(\)/);
});

test("self access context derives current assurance and active permissions server-side", async () => {
  const service = await source("identity/session-access.service.ts");
  assert.match(service, /id: authentication\.sessionId/);
  assert.match(service, /expiresAt: \{ gt: now \}/);
  assert.match(service, /scopeType: \{ in: \["GLOBAL", "SELF"\] \}/);
  assert.match(service, /role: \{ status: "ACTIVE" \}/);
  assert.match(service, /hasMfaAssurance/);
  assert.match(service, /permissions/);
});
