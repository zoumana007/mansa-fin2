/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("KYC decisions use optimistic concurrency before wallet and audit mutations", async () => {
  const service = await readFile(new URL("../src/kyc/kyc.service.ts", import.meta.url), "utf8");
  const reviewStart = service.indexOf("async review(");
  const guardedUpdate = service.indexOf("tx.kycProfile.updateMany", reviewStart);
  const conflictCheck = service.indexOf("result.count !== 1", guardedUpdate);
  const walletUpdate = service.indexOf("tx.wallet.updateMany", conflictCheck);
  const auditCreate = service.indexOf("tx.kycAudit.create", walletUpdate);

  assert.ok(reviewStart >= 0);
  assert.ok(guardedUpdate > reviewStart);
  assert.match(service.slice(guardedUpdate, conflictCheck), /version: input\.expectedVersion/);
  assert.ok(conflictCheck > guardedUpdate);
  assert.ok(walletUpdate > conflictCheck);
  assert.ok(auditCreate > walletUpdate);
});
