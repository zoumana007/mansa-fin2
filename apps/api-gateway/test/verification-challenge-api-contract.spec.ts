import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = (path: string) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");

void test("verification challenge API is authenticated, throttled and OTP-free", async () => {
  const [controller, dto] = await Promise.all([
    source("identity/verification-challenge.controller.ts"),
    source("identity/dto/verification-challenge.dto.ts"),
  ]);
  assert.match(controller, /@Controller\("v1\/verification-challenges"\)/);
  assert.match(controller, /@RequireAuthenticated\(\)/);
  assert.equal([...controller.matchAll(/@Throttle\(/g)].length, 3);
  assert.match(controller, /@Post\(":challengeId\/verify"\)/);
  assert.match(controller, /@Post\(":challengeId\/contact-proof"\)/);
  assert.match(controller, /@Get\(":challengeId"\)/);
  assert.match(controller, /proofStrength: "CONTACT_OWNERSHIP_BASIC"/);
  assert.match(dto, /clientRequestId/);
  assert.match(dto, /verificationRequestId/);
  assert.doesNotMatch(controller, /console\.log|contactHash|challengeHash/);
});
