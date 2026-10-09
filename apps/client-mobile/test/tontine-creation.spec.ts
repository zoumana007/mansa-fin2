import assert from "node:assert/strict";
import test from "node:test";
import {
  buildTontineDraft,
  initialTontineCreationForm,
  tontineCreationIssues,
  verifyTontineDraftResponse,
} from "../src/services/tontine-creation";
import { createClientTontineDraft, TontineRequestError } from "../src/api/tontines";
const wallet = {
  id: "wallet",
  publicReference: "w",
  countryCode: "ML",
  currencyCode: "XOF",
  environment: "sandbox",
  status: "ACTIVE",
};
const now = new Date("2026-10-09T10:00:00Z");
const valid = () => ({
  ...initialTontineCreationForm(),
  name: " Solidarité ",
  amount: "10000",
  target: "10",
  maximum: "12",
  startDate: "2030-01-01",
  reviewed: true,
});

void test("creation preserves wallet scope, exact amounts and all selected policies", () => {
  const input = buildTontineDraft(
    {
      ...valid(),
      description: " Ensemble ",
      multipleParts: true,
      sharedParts: true,
      maxParts: "3",
      deathPolicy: "GROUP_CONTINUITY",
      deathContribution: "GROUP_SOLIDARITY",
      requireBeneficiary: false,
      unanimous: false,
      creatorMayPropose: false,
    },
    wallet,
    "stable-key",
    now,
  );
  assert.equal(input.name, "Solidarité");
  assert.equal(input.description, "Ensemble");
  assert.equal(input.contributionAmount, "10000");
  assert.equal(input.countryCode, wallet.countryCode);
  assert.equal(input.currencyCode, wallet.currencyCode);
  assert.equal(input.environment, wallet.environment);
  assert.equal(input.idempotencyKey, "stable-key");
  assert.equal(input.startDate, "2030-01-01T09:00:00.000Z");
  assert.deepEqual(input.sharePolicy, {
    multipleIndividualPartsAllowed: true,
    coOwnedPartsAllowed: true,
    maxPartsPerMember: 3,
  });
  assert.deepEqual(input.deathPolicy, {
    policy: "GROUP_CONTINUITY",
    contributionAfterDeath: "GROUP_SOLIDARITY",
    requireBeneficiary: false,
  });
  assert.deepEqual(input.governancePolicy, {
    requireUnanimousAcceptance: false,
    creatorMayProposeChanges: false,
    memberApprovalRequiredForMaterialChanges: true,
  });
  assert.equal("creatorUserId" in input, false);
  assert.equal("pricing" in input, false);
});
void test("amount conversion retains every minor unit and rejects invalid precision", () => {
  assert.equal(
    buildTontineDraft(
      { ...valid(), amount: "12345678901234567,89" },
      { ...wallet, currencyCode: "EUR" },
      "stable-key",
      now,
    ).contributionAmount,
    "1234567890123456789",
  );
  for (const amount of ["0", "-10", "1.5", "1e6"])
    assert.throws(() => buildTontineDraft({ ...valid(), amount }, wallet, "stable-key", now));
  assert.throws(() =>
    buildTontineDraft(
      { ...valid(), amount: "1,234" },
      { ...wallet, currencyCode: "EUR" },
      "stable-key",
      now,
    ),
  );
  assert.throws(() =>
    buildTontineDraft({ ...valid(), amount: "9223372036854775808" }, wallet, "stable-key", now),
  );
});
void test("invalid counts, calendar, grace and parts cannot reach submission", () => {
  for (const change of [
    { minimum: "1" },
    { target: "1" },
    { target: "13" },
    { maximum: "10001" },
    { startDate: "2030-02-30" },
    { startDate: "2026-10-01" },
    { dueTime: "25:00" },
    { graceMinutes: "-1" },
    { graceMinutes: "10081" },
    { maxParts: "0" },
    { maxParts: "11" },
    { reviewed: false },
    { frequency: "CUSTOM_SCHEDULE" },
    { rotation: "CUSTOM_ALLOWED_POLICY" },
  ])
    assert.throws(() => buildTontineDraft({ ...valid(), ...change }, wallet, "stable-key", now));
  assert.throws(() =>
    buildTontineDraft(valid(), { ...wallet, status: "BLOCKED" }, "stable-key", now),
  );
  assert.equal(
    tontineCreationIssues(initialTontineCreationForm(), now).some((issue) => issue.step === 0),
    true,
  );
});
void test("only a matching server-shaped creation response is accepted", () => {
  assert.doesNotThrow(() => {
    verifyTontineDraftResponse({
      publicReference: "tnt_abc",
      status: "DRAFT",
      createdAt: now.toISOString(),
    });
  });
  for (const value of [
    null,
    {},
    { publicReference: "wallet", status: "DRAFT", createdAt: now.toISOString() },
    { publicReference: "tnt_abc", status: "DRAFT", createdAt: "bad" },
  ])
    assert.throws(() => {
      verifyTontineDraftResponse(value);
    });
});
void test("creation sends its stable key and classifies explicit rejection without exposing tokens", async () => {
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "test-token",
    payerWalletId: "wallet",
  };
  const input = buildTontineDraft(valid(), wallet, "stable-key", now);
  const fetcher: typeof fetch = (url, init) => {
    assert.equal(typeof url === "string" ? url : "", "https://api.example.test/v1/tontines");
    assert.equal(init?.method, "POST");
    assert.equal(typeof init.body, "string");
    assert.deepEqual(JSON.parse(init.body as string), input);
    return Promise.resolve(
      new Response(JSON.stringify({ message: "Invalid rules" }), { status: 400 }),
    );
  };
  await assert.rejects(
    createClientTontineDraft(session, input, fetcher),
    (error: unknown) => error instanceof TontineRequestError && error.status === 400,
  );
});
