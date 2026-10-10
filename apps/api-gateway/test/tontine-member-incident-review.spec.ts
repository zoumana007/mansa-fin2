import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("an approved death incident requires a documented compliance decision and never returns a payment instruction", async () => {
  const database = {
    tontineMemberIncident: {
      findFirst: () =>
        Promise.resolve({
          id: "incident-id",
          tontineId: "tontine-id",
          status: "UNDER_REVIEW",
          policySnapshot: { policy: "FAMILY_PROTECTION", contributionAfterDeath: "WAIVE" },
          member: { userId: "member-id" },
        }),
      updateMany: () => Promise.resolve({ count: 1 }),
    },
    tontineMemberIncidentEvidence: { count: () => Promise.resolve(1) },
    tontineAudit: { create: () => Promise.resolve({}) },
  };
  const prisma = {
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await assert.rejects(
    service.transitionMemberIncident("reviewer-id", "tnt_reference", "tni_reference", "APPROVE"),
    /decision note is required/,
  );
  const result = await service.transitionMemberIncident(
    "reviewer-id",
    "tnt_reference",
    "tni_reference",
    "APPROVE",
    "Preuves vérifiées.",
  );

  assert.deepEqual(result, {
    publicReference: "tni_reference",
    status: "APPROVED",
    nextAction: {
      policy: "FAMILY_PROTECTION",
      contributionAfterDeath: "WAIVE",
      execution: "REQUIRES_SEPARATE_SUCCESSION_OR_REPLACEMENT_WORKFLOW",
      automaticPayment: false,
    },
  });
});

function reviewHarness(evidenceCount = 1, updatedCount = 1) {
  let evidenceQuery: unknown;
  let updates = 0;
  let audits = 0;
  const database = {
    tontineMemberIncident: {
      findFirst: () =>
        Promise.resolve({
          id: "incident",
          tontineId: "tontine",
          status: "UNDER_REVIEW",
          policySnapshot: {},
          member: { userId: "member" },
        }),
      updateMany: () => {
        updates++;
        return Promise.resolve({ count: updatedCount });
      },
    },
    tontineMemberIncidentEvidence: {
      count: (query: unknown) => {
        evidenceQuery = query;
        return Promise.resolve(evidenceCount);
      },
    },
    tontineAudit: {
      create: () => {
        audits++;
        return Promise.resolve({});
      },
    },
  };
  let attempts = 0;
  let conflicts = 0;
  const service = new TontineService(
    {
      $transaction: (
        operation: (client: typeof database) => Promise<unknown>,
        options: unknown,
      ) => {
        assert.deepEqual(options, { isolationLevel: "Serializable" });
        attempts++;
        if (attempts <= conflicts)
          return Promise.reject(
            Object.assign(new Error("serialization conflict"), { code: "P2034" }),
          );
        return operation(database);
      },
    } as never,
    {} as never,
    {} as never,
  );
  return {
    service,
    setConflicts: (value: number) => {
      conflicts = value;
    },
    state: () => ({ evidenceQuery, updates, audits, attempts }),
  };
}

void test("approval accepts only confirmed attached evidence from the same incident", async () => {
  const fixture = reviewHarness(0);
  await assert.rejects(
    fixture.service.transitionMemberIncident(
      "reviewer",
      "group",
      "incident",
      "APPROVE",
      "Reviewed evidence",
    ),
    /verified attached evidence/,
  );
  assert.deepEqual(fixture.state().evidenceQuery, {
    where: {
      incidentId: "incident",
      document: { is: { incidentId: "incident", status: "ATTACHED", confirmedAt: { not: null } } },
    },
  });
  assert.equal(fixture.state().updates, 0);
  assert.equal(fixture.state().audits, 0);
});

void test("review rejects invalid actions and notes before starting a transaction", async () => {
  const fixture = reviewHarness();
  for (const action of ["INVALID", "__proto__", "constructor"]) {
    await assert.rejects(
      fixture.service.transitionMemberIncident(
        "reviewer",
        "group",
        "incident",
        action as never,
        "Reviewed",
      ),
      /Invalid incident review action/,
    );
  }
  for (const note of ["  ", "a".repeat(1001)]) {
    await assert.rejects(
      fixture.service.transitionMemberIncident("reviewer", "group", "incident", "APPROVE", note),
      /Invalid incident decision note/,
    );
  }
  assert.equal(fixture.state().attempts, 0);
});

void test("review retries only serialization failures, within the existing three-attempt bound", async () => {
  const fixture = reviewHarness();
  fixture.setConflicts(2);
  await fixture.service.transitionMemberIncident(
    "reviewer",
    "group",
    "incident",
    "APPROVE",
    "Reviewed evidence",
  );
  assert.equal(fixture.state().attempts, 3);
  assert.equal(fixture.state().audits, 1);
  const exhausted = reviewHarness();
  exhausted.setConflicts(3);
  await assert.rejects(
    exhausted.service.transitionMemberIncident(
      "reviewer",
      "group",
      "incident",
      "APPROVE",
      "Reviewed evidence",
    ),
    /serialization conflict/,
  );
  assert.equal(exhausted.state().attempts, 3);
});

void test("a concurrent decision is rejected without another audit or business-error retry", async () => {
  const fixture = reviewHarness(1, 0);
  await assert.rejects(
    fixture.service.transitionMemberIncident(
      "reviewer",
      "group",
      "incident",
      "APPROVE",
      "Reviewed evidence",
    ),
    /changed concurrently/,
  );
  assert.equal(fixture.state().attempts, 1);
  assert.equal(fixture.state().audits, 0);
});
