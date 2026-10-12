import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { TontineRefundSettlementController } from "../src/tontine/tontine-refund-settlement.controller.js";
import {
  AUTHENTICATED_ONLY_KEY,
  MFA_REQUIRED_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "../src/security/access.decorators.js";
import type { AuthenticatedRequest } from "../src/security/authenticated-request.js";

void test("manual settlement routes require authentication, MFA and the separate execution permission", () => {
  const read: (key: string) => unknown = (key) =>
    Reflect.getMetadata(key, TontineRefundSettlementController);
  assert.equal(read(AUTHENTICATED_ONLY_KEY), true);
  assert.equal(read(MFA_REQUIRED_KEY), true);
  assert.deepEqual(read(REQUIRED_PERMISSIONS_KEY), ["tontine.refund.execute"]);
});
void test("manual settlement controller forwards only the authenticated actor and scoped input", async () => {
  const calls: unknown[] = [];
  const service = {
    executeManual: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve({ status: "PAID" });
    },
    readManual: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve(null);
    },
  };
  const controller = new TontineRefundSettlementController(service as never);
  const request = { authentication: { userId: "operator" } } as AuthenticatedRequest;
  const input = { countryCode: "ML", environment: "SANDBOX", note: "Principal approuvé" };
  await controller.execute("tnt_test", "tnrf_test", input, request);
  await controller.read("tnt_test", "tnrf_test", input, request);
  assert.deepEqual(calls, [
    ["operator", "tnt_test", "tnrf_test", input],
    ["operator", "tnt_test", "tnrf_test", input],
  ]);
});
