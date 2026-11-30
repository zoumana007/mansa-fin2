import assert from "node:assert/strict";
import test from "node:test";
import { TontineDecisionProcessor } from "../src/tontine/tontine-decision.processor.js";

void test("expired decisions are atomically retired and audited", async () => {
  const calls: { target: string; value: unknown }[] = [];
  const database = {
    tontineDecision: {
      updateMany: (value: unknown) => {
        calls.push({ target: "decision", value });
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      create: (value: unknown) => {
        calls.push({ target: "audit", value });
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    tontineDecision: {
      findMany: () =>
        Promise.resolve([
          { id: "decision-id", tontineId: "tontine-id", publicReference: "tnd_reference" },
        ]),
    },
    $transaction: async (callback: (client: typeof database) => Promise<void>) =>
      callback(database),
  };
  const processor = new TontineDecisionProcessor(prisma as never);

  await processor.expireOpenDecisions();

  assert.deepEqual(
    calls.map((call) => call.target),
    ["decision", "audit"],
  );
  assert.deepEqual(calls[1]?.value, {
    data: {
      tontineId: "tontine-id",
      action: "tontine.decision.expired",
      details: { decisionReference: "tnd_reference" },
    },
  });
});

void test("a concurrently finalized decision does not receive an expiry audit", async () => {
  const calls: string[] = [];
  const database = {
    tontineDecision: {
      updateMany: () => {
        calls.push("decision");
        return Promise.resolve({ count: 0 });
      },
    },
    tontineAudit: {
      create: () => {
        calls.push("audit");
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    tontineDecision: {
      findMany: () =>
        Promise.resolve([
          { id: "decision-id", tontineId: "tontine-id", publicReference: "tnd_reference" },
        ]),
    },
    $transaction: async (callback: (client: typeof database) => Promise<void>) =>
      callback(database),
  };
  const processor = new TontineDecisionProcessor(prisma as never);

  await processor.expireOpenDecisions();

  assert.deepEqual(calls, ["decision"]);
});
