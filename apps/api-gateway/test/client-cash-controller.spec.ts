import assert from "node:assert/strict";
import test from "node:test";

import { ClientCashController } from "../src/agent/client-cash.controller.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(
  fileURLToPath(new URL("../src/agent/client-cash.controller.ts", import.meta.url)),
  "utf8",
);

void test("client cash routes explicitly require authentication", () => {
  assert.match(source, /@RequireAuthenticated\(\)/);
  assert.equal((source.match(/@RequireMfa\(\)/g) ?? []).length, 3);
});

void test("client cash controller passes authenticated user to the service", async () => {
  const calls: unknown[] = [];
  const service = {
    listVisibleAgents: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve({ agents: [] });
    },
    quoteFee: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve({ totalCustomerDebit: "10100" });
    },
    authorizeWithdrawal: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve({ authorizationId: "authorization-1" });
    },
    cancelWithdrawalAuthorization: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve({ status: "CANCELLED" });
    },
    listTransactions: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve([]);
    },
    listReceipts: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve([]);
    },
    getReceipt: (...args: unknown[]) => {
      calls.push(args);
      return Promise.resolve({ id: "receipt-1" });
    },
  };
  const controller = new ClientCashController(service as never);
  const request = { authentication: { userId: "user-1" } } as never;

  await controller.listAgents("11111111-1111-4111-8111-111111111111", request);
  await controller.quoteFee(
    {
      walletId: "11111111-1111-4111-8111-111111111111",
      operationType: "WITHDRAWAL",
      amount: "10000",
    },
    request,
  );
  await controller.authorizeWithdrawal(
    {
      walletId: "11111111-1111-4111-8111-111111111111",
      agentReference: "agt_public_1",
      amount: "10000",
    },
    request,
  );
  await controller.cancelWithdrawalAuthorization("22222222-2222-4222-8222-222222222222", request);
  await controller.listTransactions(request);
  await controller.listReceipts(request);
  await controller.getReceipt("33333333-3333-4333-8333-333333333333", request);

  assert.deepEqual(calls[0], ["user-1", "11111111-1111-4111-8111-111111111111"]);
  assert.deepEqual(calls[1], [
    "user-1",
    {
      walletId: "11111111-1111-4111-8111-111111111111",
      operationType: "WITHDRAWAL",
      amount: "10000",
    },
  ]);
  assert.deepEqual(calls[2], [
    "user-1",
    {
      walletId: "11111111-1111-4111-8111-111111111111",
      agentReference: "agt_public_1",
      amount: "10000",
    },
  ]);
  assert.deepEqual(calls[3], ["user-1", "22222222-2222-4222-8222-222222222222"]);
  assert.deepEqual(calls[4], ["user-1"]);
  assert.deepEqual(calls[5], ["user-1"]);
  assert.deepEqual(calls[6], ["user-1", "33333333-3333-4333-8333-333333333333"]);
});
