/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

test("payment operator reads require MFA without changing self-service routes", async () => {
  const controller = await readFile(
    new URL("../src/payment/payment.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    controller,
    /@Get\(\)\s*@RequireMfa\(\)\s*@RequirePermissions\(PAYMENT_PERMISSIONS\.read\)/,
  );
  assert.match(
    controller,
    /@Get\("audit"\)\s*@RequireMfa\(\)\s*@RequirePermissions\(PAYMENT_PERMISSIONS\.auditRead\)/,
  );
  assert.doesNotMatch(controller, /@Get\("me"\)\s*@RequireMfa\(\)/);
});
