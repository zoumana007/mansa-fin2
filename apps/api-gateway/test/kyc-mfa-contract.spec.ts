import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

void test("KYC operator endpoints require MFA in addition to their exact permission", async () => {
  const controller = await readFile(
    new URL("../src/kyc/kyc.controller.ts", import.meta.url),
    "utf8",
  );

  assert.match(
    controller,
    /@Get\(\)\s+@RequireMfa\(\)\s+@RequirePermissions\(KYC_PERMISSIONS\.read\)/,
  );
  assert.match(
    controller,
    /@Post\(":id\/review"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(KYC_PERMISSIONS\.review\)/,
  );
  assert.match(
    controller,
    /@Get\("audit"\)\s+@RequireMfa\(\)\s+@RequirePermissions\(KYC_PERMISSIONS\.auditRead\)/,
  );
});
