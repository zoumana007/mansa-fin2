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

  assert.deepEqual(calls[0], ["user-1", "11111111-1111-4111-8111-111111111111"]);
  assert.deepEqual(calls[1], [
    "user-1",
    {
      walletId: "11111111-1111-4111-8111-111111111111",
      operationType: "WITHDRAWAL",
      amount: "10000",
    },
  ]);
});
