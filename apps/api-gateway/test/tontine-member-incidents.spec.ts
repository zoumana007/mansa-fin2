import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("a death report records an immutable policy snapshot without changing membership or paying funds", async () => {
  const calls: string[] = [];
  const database = {
    tontine: {
      findFirst: () => Promise.resolve({
        id: "tontine-id", creatorUserId: "creator-id", deathPolicy: { policy: "FAMILY_PROTECTION" },
        members: [{ id: "member-id", userId: "member-user-id" }],
      }),
    },
    tontineMemberIncident: {
      create: (input: { data: { policySnapshot: unknown } }) => {
        calls.push(`incident:${JSON.stringify(input.data.policySnapshot)}`);
        return Promise.resolve({ publicReference: "tni_reference", type: "DEATH", status: "REPORTED", reportedAt: new Date(0) });
      },
    },
    tontineAudit: { create: () => { calls.push("audit"); return Promise.resolve({}); } },
  };
  const prisma = { $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database) };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  const result = await service.reportMemberIncident("reporter-id", "tnt_reference", "amina", "DEATH", "Décès signalé au groupe.");

  assert.equal(result.status, "REPORTED");
  assert.deepEqual(calls, ["incident:{\"policy\":\"FAMILY_PROTECTION\"}", "audit"]);
});
