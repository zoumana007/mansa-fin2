import assert from "node:assert/strict";
import test from "node:test";
import {
  voteClientTontineRoundReplan,
  type ClientTontineDecisionRecord,
} from "../src/api/tontines";
import { tontineRoundReplanPayload } from "../src/services/tontine-round-replan";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  payerWalletId: "wallet",
};
const payload = {
  version: 1,
  roundNumber: 1,
  countryCode: "ML",
  environment: "SANDBOX",
  currencyCode: "XOF",
  originalGross: "20000",
  remainingGross: "15000",
  refundedPrincipal: "5000",
  previousDueAt: "2026-01-01T00:00:00Z",
  evidenceHash: "a".repeat(64),
  snapshotHash: "b".repeat(64),
  mode: "REDUCED_PAYOUT",
  newDueAt: null,
  reason: "Montant réduit consenti",
};
const decision = {
  type: "REFUND_ROUND_REPLAN",
  status: "VOTING",
  payload,
} as ClientTontineDecisionRecord;
void test("Client validates remaining principal and the explicit plan before enabling vote", () => {
  assert.equal(tontineRoundReplanPayload(decision)?.remainingGross, "15000");
  for (const bad of [
    { ...payload, remainingGross: "16000" },
    { ...payload, snapshotHash: "forged" },
    { ...payload, newDueAt: "2099-01-01" },
    { ...payload, mode: "DEFER", newDueAt: "2025-01-01" },
  ])
    assert.equal(tontineRoundReplanPayload({ ...decision, payload: bad }), null);
  assert.equal(tontineRoundReplanPayload({ ...decision, status: "PAID" }), null);
  assert.equal(
    tontineRoundReplanPayload({ ...decision, status: "EXECUTED" })?.mode,
    "REDUCED_PAYOUT",
  );
  assert.equal(
    tontineRoundReplanPayload({
      ...decision,
      status: "EXECUTED",
      payload: { ...payload, mode: "DEFER", newDueAt: "2099-01-01T00:00:00Z" },
    })?.mode,
    "DEFER",
  );
});
void test("Client uses dedicated consent route and refuses a substituted hash or payment response", async () => {
  const input = {
    countryCode: "ML",
    environment: "SANDBOX",
    choice: "APPROVE" as const,
    expectedSnapshotHash: payload.snapshotHash,
  };
  const response = {
    publicReference: "tnd_test",
    status: "APPROVED",
    payload,
    executionAvailable: false,
    requiresNewPayoutReviews: true,
  };
  const result = await voteClientTontineRoundReplan(
    session,
    "tnt_test",
    "tnd_test",
    input,
    (url, options) => {
      assert.match(
        typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
        /refund-replans\/tnd_test\/votes$/,
      );
      assert.ok(options);
      assert.equal(options.method, "POST");
      assert.equal(options.cache, "no-store");
      assert.equal(typeof options.body, "string");
      assert.deepEqual(JSON.parse(options.body as string), input);
      return Promise.resolve(Response.json(response));
    },
  );
  assert.deepEqual(result, response);
  for (const bad of [
    { ...response, executionAvailable: true },
    { ...response, status: "PAID" },
    { ...response, payload: { ...payload, snapshotHash: "c".repeat(64) } },
  ])
    await assert.rejects(
      voteClientTontineRoundReplan(session, "tnt_test", "tnd_test", input, () =>
        Promise.resolve(Response.json(bad)),
      ),
    );
});
