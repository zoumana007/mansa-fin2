import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("an approved death incident requires a documented compliance decision and never returns a payment instruction", async () => {
  const database = {
    tontineMemberIncident: {
      findFirst: () => Promise.resolve({ id: "incident-id", tontineId: "tontine-id", status: "UNDER_REVIEW", policySnapshot: { policy: "FAMILY_PROTECTION", contributionAfterDeath: "WAIVE" }, member: { userId: "member-id" } }),
      updateMany: () => Promise.resolve({ count: 1 }),
    },
    tontineMemberIncidentEvidence: { count: () => Promise.resolve(1) },
    tontineAudit: { create: () => Promise.resolve({}) },
  };
  const prisma = { $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database) };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await assert.rejects(service.transitionMemberIncident("reviewer-id", "tnt_reference", "tni_reference", "APPROVE"), /decision note is required/);
  const result = await service.transitionMemberIncident("reviewer-id", "tnt_reference", "tni_reference", "APPROVE", "Preuves vérifiées.");

  assert.deepEqual(result, {
    publicReference: "tni_reference", status: "APPROVED",
    nextAction: { policy: "FAMILY_PROTECTION", contributionAfterDeath: "WAIVE", execution: "REQUIRES_SEPARATE_SUCCESSION_OR_REPLACEMENT_WORKFLOW", automaticPayment: false },
  });
});
