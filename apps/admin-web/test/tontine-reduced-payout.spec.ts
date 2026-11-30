import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TontineReducedPayoutWorkspace } from "../src/components/TontineReducedPayoutWorkspace";
import { TontineReducedPayoutFacts } from "../src/components/TontineReducedPayoutFacts";
import { visibleAdminSections } from "../src/auth/access-policy";
import {
  assertReducedPlanPreparation,
  canReadReducedPayout,
  formatReducedAmount,
  parseReducedExecution,
  parseReducedPreparation,
  performReducedIntent,
  readReducedForDecision,
  readReducedPayout,
  reconcileReducedIntent,
  reducedIntentConfirmed,
  type ReducedIntent,
  type ReducedPreparation,
} from "../src/tontine/tontine-reduced-payout";
import { parseRoundReplanDecision } from "../src/tontine/tontine-round-replan";
import { calculateTontinePayout } from "../../api-gateway/src/tontine/tontine-payout-policy";
const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set([
      "tontine.compliance.review",
      "tontine.fraud.review",
      "tontine.payout.reduced.execute",
    ]),
  },
};
const context = { reference: "tnt_test", countryCode: "ML", environment: "SANDBOX" };
const preparation: ReducedPreparation = {
  publicReference: "tnrp_test",
  decisionReference: "tnd_test",
  decisionSnapshotHash: "a".repeat(64),
  version: 1,
  allocationPolicy: "EXACT_V1",
  ...context,
  currencyCode: "XOF",
  roundNumber: 1,
  status: "PENDING_REVIEW",
  snapshotHash: "b".repeat(64),
  originalGross: "20000",
  refundedPrincipal: "5000",
  remainingGross: "15000",
  originalPayoutReference: "tnpay_original",
  complianceReviewed: false,
  fraudReviewed: false,
  moneyMoved: false,
  executionAvailable: false,
  amounts: {
    gross: "15000",
    fee: "400",
    tax: "40",
    commission: "100",
    net: "14560",
    allocations: [
      { memberId: "member1", allocationBps: 7500, amount: "10920" },
      { memberId: "member2", allocationBps: 2500, amount: "3640" },
    ],
  },
};
const approved: ReducedPreparation = {
  ...preparation,
  status: "APPROVED",
  complianceReviewed: true,
  fraudReviewed: true,
  executionAvailable: true,
};
void test("Control validates and renders exact reduced shares without rounding or losing sub-units", () => {
  const exact = structuredClone(preparation);
  exact.allocationPolicy = "EXACT_FRACTIONAL_V1";
  exact.amounts.allocations = [
    { memberId: "a", allocationBps: 3333, amount: "4852", fractionalAtoms: 8480 },
    { memberId: "b", allocationBps: 6667, amount: "9707", fractionalAtoms: 1520 },
  ];
  const parsed = parseReducedPreparation(exact);
  const html = renderToStaticMarkup(
    createElement(TontineReducedPayoutFacts, { view: { preparation: parsed, settlement: null } }),
  );
  assert.match(html, /4 852,848 XOF/);
  assert.match(html, /9 707,152 XOF/);
  assert.equal(formatReducedAmount("0", "XOF", 5000), "0,5 XOF");
  assert.equal(formatReducedAmount("50", "EUR", 5000), "0,505 EUR");
  assert.equal(formatReducedAmount("50", "KWD", 1), "0,0500001 KWD");
  const subUnit = structuredClone(exact);
  subUnit.originalGross = "2";
  subUnit.refundedPrincipal = "1";
  subUnit.remainingGross = "1";
  subUnit.amounts = {
    gross: "1",
    fee: "0",
    tax: "0",
    commission: "0",
    net: "1",
    allocations: ["a", "b"].map((memberId) => ({
      memberId,
      allocationBps: 5000,
      amount: "0",
      fractionalAtoms: 5000,
    })),
  };
  assert.equal(parseReducedPreparation(subUnit).amounts.allocations[0]?.amount, "0");
  for (const fraction of [undefined, 8481, -1, 10000, 0.5]) {
    const changed = structuredClone(exact);
    Object.assign(changed.amounts.allocations[0] ?? {}, { fractionalAtoms: fraction });
    assert.throws(() => parseReducedPreparation(changed));
  }
  const downgraded = { ...exact, allocationPolicy: "EXACT_V1" };
  assert.throws(() => parseReducedPreparation(downgraded));
});
const paid = {
  publicReference: "tnrpay_test",
  preparationReference: "tnrp_test",
  status: "PAID",
  snapshotHash: preparation.snapshotHash,
  countryCode: "ML",
  environment: "SANDBOX",
  currencyCode: "XOF",
  roundNumber: 1,
  paidAt: "2026-01-01T12:00:00.000Z",
  moneyMoved: true,
  executionAvailable: false,
};
const execution = {
  preparation: approved,
  preparationReference: "tnrp_test",
  status: "APPROVED",
  snapshotHash: approved.snapshotHash,
  countryCode: "ML",
  environment: "SANDBOX",
  currencyCode: "XOF",
  roundNumber: 1,
  moneyMoved: false,
  executionAvailable: true,
};
const plan = parseRoundReplanDecision({
  publicReference: "tnd_test",
  status: "APPROVED",
  expiresAt: "2099-01-01T00:00:00.000Z",
  executionAvailable: false,
  requiresNewPayoutReviews: true,
  payload: {
    version: 1,
    roundNumber: 1,
    countryCode: "ML",
    environment: "SANDBOX",
    currencyCode: "XOF",
    originalGross: "20000",
    remainingGross: "15000",
    refundedPrincipal: "5000",
    previousDueAt: "2026-01-01T00:00:00.000Z",
    mode: "REDUCED_PAYOUT",
    newDueAt: null,
    reason: "Montant réduit consenti",
    snapshotHash: preparation.decisionSnapshotHash,
    evidenceHash: "c".repeat(64),
  },
});
function urlOf(value: string | URL | Request) {
  return typeof value === "string" ? value : value instanceof URL ? value.href : value.url;
}
void test("Control validates backend exact and largest-remainder results, including ties and BIGINT precision", () => {
  const free = {
    fixedFeeAmount: 0n,
    variableFeeBps: 0,
    minimumFeeAmount: null,
    maximumFeeAmount: null,
    taxBps: 0,
    mansaCommissionBps: 0,
    merchantCommissionBps: 0,
    partnerCommissionBps: 0,
  };
  for (const [net, bps] of [
    [14559n, [7500, 2500]],
    [3n, [5000, 5000]],
    [9560n, [3333, 3333, 3334]],
    [9223372036854775806n, [3333, 3333, 3334]],
  ] as const) {
    const amounts = calculateTontinePayout(
      net,
      free,
      bps.map((allocationBps, index) => ({
        memberId: `m${String(index)}`,
        userId: `u${String(index)}`,
        walletId: `w${String(index)}`,
        accountId: `a${String(index)}`,
        allocationBps,
      })),
      true,
    );
    const proof = {
      ...preparation,
      allocationPolicy: "LARGEST_REMAINDER_V1",
      originalGross: (net + 1n).toString(),
      refundedPrincipal: "1",
      remainingGross: net.toString(),
      amounts,
    };
    const parsed = parseReducedPreparation(proof);
    assert.equal(parsed.allocationPolicy, "LARGEST_REMAINDER_V1");
    assert.deepEqual(
      parsed.amounts.allocations.map((item) => item.amount),
      amounts.allocations.map((item) => item.amount),
    );
    assert.deepEqual(
      parsed.amounts.allocations.map((item) => item.memberId),
      amounts.allocations.map((item) => item.memberId),
    );
    assert.equal(JSON.stringify(parsed).includes("walletId"), false);
    assert.throws(() => parseReducedPreparation({ ...proof, allocationPolicy: "EXACT_V1" }));
    assert.throws(() => parseReducedPreparation({ ...proof, allocationPolicy: undefined }));
  }
  assert.equal(
    parseReducedPreparation({ ...preparation, allocationPolicy: undefined }).allocationPolicy,
    "EXACT_V1",
  );
  assert.throws(() => parseReducedPreparation({ ...preparation, allocationPolicy: "UNKNOWN" }));
});
void test("rounded Control evidence rejects a balanced but wrong recipient or tie winner", () => {
  const proof = {
    ...preparation,
    allocationPolicy: "LARGEST_REMAINDER_V1",
    amounts: {
      ...preparation.amounts,
      allocations: [
        { memberId: "a", allocationBps: 3333, amount: "4853" },
        { memberId: "b", allocationBps: 6667, amount: "9707" },
      ],
    },
  };
  assert.equal(parseReducedPreparation(proof).amounts.net, "14560");
  assert.throws(() =>
    parseReducedPreparation({
      ...proof,
      amounts: {
        ...proof.amounts,
        allocations: [
          { memberId: "a", allocationBps: 3333, amount: "4852" },
          { memberId: "b", allocationBps: 6667, amount: "9708" },
        ],
      },
    }),
  );
  const tie = {
    ...proof,
    amounts: {
      gross: "15000",
      fee: "14997",
      tax: "0",
      commission: "0",
      net: "3",
      allocations: [
        { memberId: "a", allocationBps: 5000, amount: "2" },
        { memberId: "b", allocationBps: 5000, amount: "1" },
      ],
    },
  };
  assert.equal(parseReducedPreparation(tie).amounts.net, "3");
  assert.throws(() =>
    parseReducedPreparation({
      ...tie,
      amounts: { ...tie.amounts, allocations: [...tie.amounts.allocations].reverse() },
    }),
  );
});
void test("allocation policy changes cannot be reconciled as the displayed intent even when amounts match", () => {
  assert.throws(() =>
    reducedIntentConfirmed(
      { kind: "execute", phase: "EXECUTION", preparation: approved },
      { preparation: { ...approved, allocationPolicy: "LARGEST_REMAINDER_V1" }, settlement: null },
    ),
  );
});
void test("rounded execution posts only the frozen hash and reconciles the same paid proof", async () => {
  const rounded: ReducedPreparation = {
    ...approved,
    allocationPolicy: "LARGEST_REMAINDER_V1",
    amounts: {
      ...approved.amounts,
      allocations: [
        { memberId: "a", allocationBps: 3333, amount: "4853" },
        { memberId: "b", allocationBps: 6667, amount: "9707" },
      ],
    },
  };
  let posts = 0;
  const result = await performReducedIntent(
    session,
    context,
    { kind: "execute", phase: "EXECUTION", preparation: rounded },
    "Exécuter le versement vérifié",
    (_url, input) => {
      if (input?.method === "POST") {
        posts++;
        const body = JSON.parse(input.body as string) as Record<string, unknown>;
        assert.deepEqual(body, {
          countryCode: "ML",
          environment: "SANDBOX",
          expectedSnapshotHash: rounded.snapshotHash,
          note: "Exécuter le versement vérifié",
        });
        return Promise.resolve(Response.json(paid));
      }
      return Promise.resolve(Response.json({ ...paid, preparation: rounded }));
    },
  );
  assert.equal(result.settlement?.publicReference, paid.publicReference);
  assert.equal(result.preparation.allocationPolicy, "LARGEST_REMAINDER_V1");
  assert.equal(posts, 1);
});
void test("Control preparation validates every amount and shared part without equating approved dossier with paid funds", () => {
  const parsed = parseReducedPreparation(preparation);
  assert.equal(parsed.moneyMoved, false);
  assert.equal(parsed.amounts.net, "14560");
  assert.equal(parseReducedExecution(execution).settlement, null);
  assert.equal(
    parseReducedExecution({ ...paid, preparation: approved }).settlement?.status,
    "PAID",
  );
  for (const bad of [
    { ...preparation, moneyMoved: true },
    { ...preparation, status: "APPROVED" },
    { ...preparation, executionAvailable: true },
    { ...preparation, remainingGross: "15001" },
    { ...preparation, originalGross: "9223372036854775808" },
    { ...preparation, amounts: { ...preparation.amounts, tax: "0" } },
    {
      ...preparation,
      amounts: {
        ...preparation.amounts,
        allocations: [{ memberId: "member1", allocationBps: 10000, amount: "100" }],
      },
    },
    {
      ...preparation,
      amounts: {
        ...preparation.amounts,
        allocations: [preparation.amounts.allocations[0], preparation.amounts.allocations[0]],
      },
    },
  ])
    assert.throws(() => parseReducedPreparation(bad));
  for (const bad of [
    { ...paid, moneyMoved: false },
    { ...paid, paidAt: "2026-02-30T12:00:00.000Z" },
    { ...paid, preparationReference: "tnrp_wrong" },
    { ...paid, snapshotHash: "f".repeat(64) },
    { ...paid, currencyCode: "EUR" },
  ])
    assert.throws(() => parseReducedExecution({ ...bad, preparation: approved }));
});
void test("MFA, TLS and exact separate role privileges fail before sending any request", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(Response.json(execution));
  };
  for (const candidate of [
    { ...session, access: { ...session.access, mfaVerified: false } },
    { ...session, access: { ...session.access, authenticated: false } },
    { ...session, access: { ...session.access, permissions: new Set(["tontine.refund.execute"]) } },
    { ...session, apiBaseUrl: "http://remote.test" },
    { ...session, apiBaseUrl: "https://login:secret@api.mansa.test" },
    { ...session, apiBaseUrl: "https://api.mansa.test/?token=bad" },
  ])
    await assert.rejects(readReducedPayout(candidate, context, "tnrp_test", "EXECUTION", fetcher));
  assert.equal(calls, 0);
  assert.equal(
    canReadReducedPayout(
      { ...session, access: { ...session.access, permissions: new Set(["tontine.fraud.review"]) } },
      "EXECUTION",
    ),
    false,
  );
});
void test("prepare sends only consent fingerprint, justification and context, then confirms a read-only lookup", async () => {
  const intent: ReducedIntent = { kind: "prepare", phase: "COMPLIANCE", plan };
  const requests: string[] = [];
  const result = await performReducedIntent(
    session,
    context,
    intent,
    " Préparation contrôlée ",
    (url, input) => {
      assert.ok(input);
      assert.equal(input.cache, "no-store");
      assert.equal(input.credentials, "omit");
      assert.equal(input.redirect, "error");
      assert.equal(new Headers(input.headers).get("authorization"), "Bearer test-token");
      requests.push(`${input.method ?? "GET"} ${urlOf(url)}`);
      if (input.method === "POST") {
        assert.equal(typeof input.body, "string");
        assert.deepEqual(JSON.parse(input.body as string), {
          countryCode: "ML",
          environment: "SANDBOX",
          expectedSnapshotHash: preparation.decisionSnapshotHash,
          note: "Préparation contrôlée",
        });
      }
      return Promise.resolve(Response.json(preparation));
    },
  );
  assert.equal(result.preparation.publicReference, "tnrp_test");
  assert.equal(requests.length, 2);
  assert.match(requests[0] ?? "", /POST .*refund-replans\/tnd_test\/reduced-preparation$/);
  assert.match(
    requests[1] ?? "",
    /GET .*refund-replans\/tnd_test\/reduced-preparation\?countryCode=ML&environment=SANDBOX$/,
  );
});
void test("ordered compliance and fraud decisions carry the new dossier hash, never amounts or destinations", async () => {
  for (const phase of ["COMPLIANCE", "FRAUD"] as const)
    for (const approve of [true, false]) {
      const before =
        phase === "COMPLIANCE" ? preparation : { ...preparation, complianceReviewed: true };
      const after: ReducedPreparation = {
        ...before,
        complianceReviewed: true,
        fraudReviewed: phase === "FRAUD",
        status: !approve ? "REJECTED" : phase === "FRAUD" ? "APPROVED" : "PENDING_REVIEW",
        executionAvailable: approve && phase === "FRAUD",
      };
      let writes = 0;
      let reads = 0;
      const result = await performReducedIntent(
        session,
        context,
        { kind: "review", phase, preparation: before, approve },
        "Revue indépendante",
        (url, input) => {
          assert.ok(input);
          if (input.method === "POST") {
            writes++;
            assert.match(urlOf(url), new RegExp(`${phase.toLowerCase()}-review$`));
            assert.equal(typeof input.body, "string");
            assert.deepEqual(JSON.parse(input.body as string), {
              countryCode: "ML",
              environment: "SANDBOX",
              expectedSnapshotHash: preparation.snapshotHash,
              note: "Revue indépendante",
              approve,
            });
          } else reads++;
          return Promise.resolve(Response.json(after));
        },
      );
      assert.equal(writes, 1);
      assert.equal(reads, 1);
      assert.equal(result.preparation.status, after.status);
    }
});
void test("execution-only operator reads all displayed financial facts before a single confirmed payment request", async () => {
  const executor = {
    ...session,
    access: { ...session.access, permissions: new Set(["tontine.payout.reduced.execute"]) },
  };
  const before = await readReducedPayout(executor, context, "tnrp_test", "EXECUTION", () =>
    Promise.resolve(Response.json(execution)),
  );
  assert.equal(before.preparation.amounts.net, "14560");
  let writes = 0;
  let reads = 0;
  const result = await performReducedIntent(
    executor,
    context,
    { kind: "execute", phase: "EXECUTION", preparation: before.preparation },
    "Paiement contrôlé",
    (url, input) => {
      assert.ok(input);
      if (input.method === "POST") {
        writes++;
        assert.match(urlOf(url), /\/execute$/);
        assert.equal(typeof input.body, "string");
        assert.deepEqual(JSON.parse(input.body as string), {
          countryCode: "ML",
          environment: "SANDBOX",
          expectedSnapshotHash: approved.snapshotHash,
          note: "Paiement contrôlé",
        });
        return Promise.resolve(Response.json(paid));
      }
      reads++;
      return Promise.resolve(Response.json({ ...paid, preparation: approved }));
    },
  );
  assert.equal(writes, 1);
  assert.equal(reads, 1);
  assert.equal(result.settlement?.publicReference, "tnrpay_test");
  assert.deepEqual(visibleAdminSections(executor.access), ["Versements réduits Tontine"]);
});
void test("uncertain execution is never retried and an unpaid read does not establish request failure", async () => {
  const intent: ReducedIntent = { kind: "execute", phase: "EXECUTION", preparation: approved };
  let writes = 0;
  await assert.rejects(
    performReducedIntent(session, context, intent, "Paiement contrôlé", (_url, input) => {
      if (input?.method === "POST") writes++;
      throw new Error("network lost");
    }),
  );
  const incomplete = await reconcileReducedIntent(session, context, intent, (_url, input) => {
    assert.equal(input?.method, "GET");
    return Promise.resolve(Response.json(execution));
  });
  assert.equal(incomplete.confirmed, false);
  assert.equal(writes, 1);
  const completed = await reconcileReducedIntent(session, context, intent, (_url, input) => {
    assert.equal(input?.method, "GET");
    return Promise.resolve(Response.json({ ...paid, preparation: approved }));
  });
  assert.equal(completed.confirmed, true);
  assert.equal(writes, 1);
});
void test("a lost verification read remains uncertain even after a POST paid response", async () => {
  const intent: ReducedIntent = { kind: "execute", phase: "EXECUTION", preparation: approved };
  let writes = 0;
  await assert.rejects(
    performReducedIntent(session, context, intent, "Paiement contrôlé", (_url, input) => {
      if (input?.method === "POST") {
        writes++;
        return Promise.resolve(Response.json(paid));
      }
      throw new Error("read lost");
    }),
  );
  assert.equal(writes, 1);
});
void test("uncertain preparation is looked up by consent and absence is not treated as a confirmed result", async () => {
  const intent: ReducedIntent = { kind: "prepare", phase: "COMPLIANCE", plan };
  const missing = await reconcileReducedIntent(session, context, intent, () =>
    Promise.resolve(Response.json(null)),
  );
  assert.deepEqual(missing, { view: null, confirmed: false });
  const found = await reconcileReducedIntent(session, context, intent, () =>
    Promise.resolve(Response.json(preparation)),
  );
  assert.equal(found.confirmed, true);
  assert.equal(found.view?.preparation.publicReference, "tnrp_test");
});
void test("substituted consent, fingerprint, country, parts or payment identity prevents confirmation", async () => {
  await assert.rejects(
    readReducedForDecision(session, context, "tnd_test", () =>
      Promise.resolve(Response.json({ ...preparation, decisionReference: "tnd_wrong" })),
    ),
  );
  await assert.rejects(
    readReducedPayout(session, context, "tnrp_test", "COMPLIANCE", () =>
      Promise.resolve(Response.json({ ...preparation, countryCode: "FR" })),
    ),
  );
  assert.throws(() => {
    assertReducedPlanPreparation(plan, { ...preparation, decisionSnapshotHash: "f".repeat(64) });
  });
  for (const changed of [
    { ...approved, snapshotHash: "f".repeat(64) },
    {
      ...approved,
      amounts: {
        ...approved.amounts,
        allocations: [{ memberId: "other", allocationBps: 10000, amount: "14560" }],
      },
    },
  ])
    assert.throws(() =>
      reducedIntentConfirmed(
        { kind: "execute", phase: "EXECUTION", preparation: approved },
        { preparation: changed, settlement: null },
      ),
    );
  await assert.rejects(
    performReducedIntent(
      session,
      context,
      { kind: "execute", phase: "EXECUTION", preparation: approved },
      "Paiement contrôlé",
      (_url, input) =>
        Promise.resolve(
          Response.json(
            input?.method === "POST"
              ? paid
              : { ...paid, publicReference: "tnrpay_other", preparation: approved },
          ),
        ),
    ),
  );
});
void test("wrong ordering, unapproved or wrong-mode plans and insufficient privileges cannot send mutations", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(Response.json(preparation));
  };
  for (const intent of [
    { kind: "execute", phase: "EXECUTION", preparation },
    { kind: "review", phase: "FRAUD", preparation, approve: true },
    { kind: "prepare", phase: "COMPLIANCE", plan: { ...plan, status: "VOTING" } },
    {
      kind: "prepare",
      phase: "COMPLIANCE",
      plan: {
        ...plan,
        payload: { ...plan.payload, mode: "DEFER", newDueAt: "2099-01-01T00:00:00.000Z" },
      },
    },
  ] as ReducedIntent[])
    await assert.rejects(
      performReducedIntent(session, context, intent, "Action contrôlée", fetcher),
    );
  assert.equal(calls, 0);
});
void test("facts preserve exact financial totals, explicitly include commission within fees and separate payment proof", () => {
  assert.equal(formatReducedAmount("15000", "XOF"), "15 000 XOF");
  assert.equal(formatReducedAmount("15000", "EUR"), "150,00 EUR");
  assert.equal(formatReducedAmount("9223372036854775807", "XOF"), "9 223 372 036 854 775 807 XOF");
  const unpaid = renderToStaticMarkup(
    createElement(TontineReducedPayoutFacts, { view: { preparation: approved, settlement: null } }),
  );
  assert.match(unpaid, /pas une preuve de paiement/);
  assert.match(unpaid, /Commission incluse dans les frais/);
  assert.match(unpaid, /10 920 XOF/);
  assert.match(unpaid, /3 640 XOF/);
  assert.match(unpaid, /scope="col"/);
  assert.equal(unpaid.includes("Payé —"), false);
  const confirmed = renderToStaticMarkup(
    createElement(TontineReducedPayoutFacts, {
      view: parseReducedExecution({ ...paid, preparation: approved }),
    }),
  );
  assert.match(confirmed, /tnrpay_test/);
  assert.match(confirmed, /Payé — aucune nouvelle exécution/);
});
void test("workspace is deny-by-default, retains existing Control styles and never exposes a token or auto-loads data", () => {
  const html = renderToStaticMarkup(createElement(TontineReducedPayoutWorkspace, { session }));
  assert.match(html, /class="control-workspace"/);
  assert.match(html, /Versement réduit après remboursement/);
  assert.equal(html.includes("test-token"), false);
  assert.equal(html.includes("localStorage"), false);
  for (const access of [
    { ...session.access, mfaVerified: false },
    { ...session.access, authenticated: false },
    { ...session.access, permissions: new Set<string>() },
  ])
    assert.equal(
      renderToStaticMarkup(
        createElement(TontineReducedPayoutWorkspace, { session: { ...session, access } }),
      ),
      "",
    );
});
