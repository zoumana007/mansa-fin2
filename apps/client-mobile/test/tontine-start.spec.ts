import assert from "node:assert/strict";
import { test } from "node:test";
import type { ClientTontineStartReadiness } from "../src/api/tontines";
import {
  confirmTontineStart,
  tontineCanStart,
  tontineStartRequirements,
} from "../src/services/tontine-start";

const reference = "tnt_test";
const ready: ClientTontineStartReadiness = {
  tontineReference: reference,
  status: "DRAFT",
  currencyCode: "XOF",
  contributionAmount: "10000",
  activeMemberCount: 3,
  minMemberCount: 2,
  memberTargetCount: 3,
  estimatedRoundCount: 4,
  expectedGrossAmountPerRound: "40000",
  startDate: "2026-11-01T12:00:00.000Z",
  rotationMethod: "FIXED_ORDER",
  pricing: {
    available: true,
    feeAmount: "0",
    taxAmount: "0",
    totalPerContribution: "10000",
    paymentMethod: "MANSA_INTERNAL_TRANSFER",
  },
  participationShares: { configuredCount: 4, activeCount: 4 },
  requirements: {
    permittedStatus: true,
    minimumActiveMembersReached: true,
    startDateConfigured: true,
    rotationWorkflowReady: true,
    participationShareSchedulingReady: true,
    pricingAvailable: true,
    currentMemberConsentReady: true,
    currentMemberKycReady: true,
  },
  executable: false,
};
const session = { accessToken: "test", apiBaseUrl: "http://localhost", payerWalletId: "wallet" };

void test("configuration or pricing changes require a new review before activation", async () => {
  for (const changed of [
    { ...ready, estimatedRoundCount: 5 },
    { ...ready, startDate: "2027-02-01T12:00:00Z" },
    { ...ready, pricing: { ...ready.pricing, feeAmount: "100" } },
  ]) {
    let submitted = false;
    await assert.rejects(
      confirmTontineStart(
        session,
        reference,
        {
          readiness: () => Promise.resolve(changed),
          start: () => {
            submitted = true;
            return Promise.reject(new Error("Must not submit"));
          },
        },
        ready,
      ),
    );
    assert.equal(submitted, false);
  }
});

void test("read-only executable false does not prevent a fully eligible start", () => {
  assert.equal(tontineCanStart(ready, reference), true);
  assert.equal(tontineCanStart({ ...ready, status: "ACTIVE" }, reference), false);
  assert.equal(tontineCanStart(ready, "other"), false);
});
for (const [key] of tontineStartRequirements) {
  void test(`fails closed for missing or false ${key}`, () => {
    assert.equal(
      tontineCanStart(
        { ...ready, requirements: { ...ready.requirements, [key]: false } },
        reference,
      ),
      false,
    );
    const requirements = { ...ready.requirements };
    Reflect.deleteProperty(requirements, key);
    assert.equal(tontineCanStart({ ...ready, requirements }, reference), false);
  });
}
void test("rechecks readiness before submitting activation", async () => {
  const calls: string[] = [];
  const result = await confirmTontineStart(session, reference, {
    readiness: () => {
      calls.push("readiness");
      return Promise.resolve(ready);
    },
    start: () => {
      calls.push("start");
      return Promise.resolve({
        publicReference: reference,
        status: "ACTIVE",
        startDate: ready.startDate ?? "",
      });
    },
  });
  assert.equal(result.status, "ACTIVE");
  assert.deepEqual(calls, ["readiness", "start"]);
});
void test("stale eligibility cannot start and a failed request cannot report success", async () => {
  let starts = 0;
  await assert.rejects(
    confirmTontineStart(session, reference, {
      readiness: () =>
        Promise.resolve({
          ...ready,
          requirements: { ...ready.requirements, currentMemberKycReady: false },
        }),
      start: () => {
        starts += 1;
        return Promise.reject(new Error("Must not run"));
      },
    }),
  );
  assert.equal(starts, 0);
  await assert.rejects(
    confirmTontineStart(session, reference, {
      readiness: () => Promise.resolve(ready),
      start: () => Promise.reject(new Error("Network failure")),
    }),
  );
});
void test("rejects cross-group and malformed activation confirmations", async () => {
  for (const result of [
    { publicReference: "other", status: "ACTIVE" as const, startDate: ready.startDate ?? "" },
    { publicReference: reference, status: "ACTIVE" as const, startDate: "invalid" },
  ])
    await assert.rejects(
      confirmTontineStart(session, reference, {
        readiness: () => Promise.resolve(ready),
        start: () => Promise.resolve(result),
      }),
    );
});
