import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("an internal triage advances an open dispute and writes its audit trail", async () => {
  const calls: { target: string; value: unknown }[] = [];
  const database = {
    tontineDispute: {
      findFirst: () => Promise.resolve({ id: "dispute-id", tontineId: "tontine-id", publicReference: "tndsp_reference", openedByUserId: "member-id", tontine: { countryCode: "ML", environment: "SANDBOX" } }),
      updateMany: (value: unknown) => {
        calls.push({ target: "dispute", value });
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
    $transaction: async (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const notifications = { createWithClient: () => Promise.resolve({}) };
  const service = new TontineService(prisma as never, notifications as never, {} as never);

  const result = await service.transitionDispute("operator-id", "tnt_reference", "tndsp_reference", "TRIAGE");

  assert.deepEqual(result, { publicReference: "tndsp_reference", status: "TRIAGED" });
  assert.deepEqual(calls.map((call) => call.target), ["dispute", "audit"]);
  assert.deepEqual(calls[1]?.value, {
    data: {
      tontineId: "tontine-id",
      actorUserId: "operator-id",
      action: "tontine.dispute.triage",
      details: { disputeReference: "tndsp_reference", from: ["OPEN"], to: "TRIAGED" },
    },
  });
});

void test("a stale dispute cannot be transitioned twice", async () => {
  const database = {
    tontineDispute: {
      findFirst: () => Promise.resolve({ id: "dispute-id", tontineId: "tontine-id", publicReference: "tndsp_reference" }),
      updateMany: () => Promise.resolve({ count: 0 }),
    },
    tontineAudit: {
      create: () => Promise.resolve({}),
    },
  };
  const prisma = {
    $transaction: async (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await assert.rejects(service.transitionDispute("operator-id", "tnt_reference", "tndsp_reference", "TRIAGE"), /transition is no longer available/);
});
