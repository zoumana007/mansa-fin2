import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("a dispute opener can attach only an owned financial document as evidence", async () => {
  const calls: string[] = [];
  const database = {
    tontineDispute: {
      findFirst: () =>
        Promise.resolve({
          id: "dispute-id",
          tontineId: "tontine-id",
          publicReference: "tndsp_reference",
        }),
    },
    financialDocument: {
      findFirst: () => Promise.resolve({ id: "document-id", publicReference: "fdoc_reference" }),
    },
    tontineDisputeEvidence: {
      create: () => {
        calls.push("evidence");
        return Promise.resolve({
          publicReference: "tndse_reference",
          submittedAt: new Date(0),
          financialDocument: { publicReference: "fdoc_reference" },
        });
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
    $transaction: async (callback: (client: typeof database) => Promise<unknown>) =>
      callback(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  const result = await service.attachDisputeEvidence(
    "member-id",
    "tnt_reference",
    "tndsp_reference",
    { financialDocumentReference: "fdoc_reference", description: "Reçu" },
  );

  assert.equal(result.publicReference, "tndse_reference");
  assert.deepEqual(calls, ["evidence", "audit"]);
});
