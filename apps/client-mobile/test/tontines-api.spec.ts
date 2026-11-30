import assert from "node:assert/strict";
import test from "node:test";
import { executeClientTontineReplacement } from "../src/api/tontines.js";
import {
  prepareClientTontinePayout,
  executeClientTontinePayout,
  getClientTontinePayoutHistory,
  getClientTontinePayoutReceipt,
} from "../src/api/tontines.js";

void test("distribution preparation, execution, history and receipt stay authenticated and cannot submit client-selected amounts", async () => {
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "test-token",
    payerWalletId: "wallet",
  };
  const fetcher =
    (suffix: string, method: string) => (url: URL | RequestInfo, init?: RequestInit) => {
      assert.equal(url, `https://api.example.test/v1/tontines/tontine%2Freference/${suffix}`);
      assert.equal(init?.method, method);
      assert.equal(new Headers(init.headers).get("Authorization"), "Bearer test-token");
      assert.equal(init.body, method === "POST" ? "{}" : undefined);
      const response =
        suffix === "payouts"
          ? []
          : suffix.endsWith("payout-receipt")
            ? {
                currencyCode: "XOF",
                sourceSnapshot: {
                  tontineReference: "tontine/reference",
                  roundNumber: 1,
                  grossAmount: "100",
                  feeAmount: "0",
                  taxAmount: "0",
                  netAmount: "100",
                  amountReceived: "100",
                },
              }
            : { status: "PAID" };
      return Promise.resolve(new Response(JSON.stringify(response), { status: 200 }));
    };
  await prepareClientTontinePayout(
    session,
    "tontine/reference",
    1,
    fetcher("rounds/1/payout-prepare", "POST"),
  );
  await executeClientTontinePayout(
    session,
    "tontine/reference",
    1,
    fetcher("rounds/1/payout-execute", "POST"),
  );
  await getClientTontinePayoutHistory(session, "tontine/reference", fetcher("payouts", "GET"));
  await getClientTontinePayoutReceipt(
    session,
    "tontine/reference",
    1,
    fetcher("rounds/1/payout-receipt", "GET"),
  );
});
import {
  proposeClientTontineInitialShareRotation,
  proposeClientTontineShareRotationSwap,
} from "../src/api/tontines.js";
import {
  attachClientTontineDisputeEvidence,
  attachClientTontineMemberIncidentEvidence,
  createClientTontineDraft,
  createClientTontineParticipationShare,
  getClientTontine,
  getClientTontineAudit,
  getClientTontineContributionSchedule,
  getClientTontineMetrics,
  getClientTontinePayoutReadiness,
  getClientTontineStartReadiness,
  inviteClientTontineMember,
  listClientSentTontineInvitations,
  listClientTontineDisputeEvidence,
  listClientTontineInvitations,
  proposeClientTontineInitialRotation,
  proposeClientTontineLifecycle,
  quoteClientTontineContribution,
  requestClientTontineExit,
  revokeClientTontineInvitation,
  startClientTontine,
} from "../src/api/tontines.js";

void test("tontine contribution quote is authenticated and cannot initiate a debit", async () => {
  let requestedUrl = "";
  let requestedMethod = "";
  let requestedBody = "";
  const quote = await quoteClientTontineContribution(
    {
      apiBaseUrl: "https://api.example.test/",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "contribution/reference",
    "wallet-id",
    (input: URL | RequestInfo, init?: RequestInit) => {
      requestedUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestedMethod = String(init?.method);
      requestedBody = typeof init?.body === "string" ? init.body : "";
      return Promise.resolve(
        new Response(
          JSON.stringify({
            contributionReference: "reference",
            sourceWalletId: "wallet-id",
            currencyCode: "XOF",
            dueAt: "2026-01-01T00:00:00.000Z",
            amountBase: "100",
            feeAmount: "2",
            taxAmount: "0",
            totalAmount: "102",
            paymentMethod: "MANSA_INTERNAL_TRANSFER",
            feeBreakdownAvailable: true,
            requiresExplicitConfirmation: true,
          }),
          { status: 200 },
        ),
      );
    },
  );
  assert.equal(
    requestedUrl,
    "https://api.example.test/v1/tontines/contributions/contribution%2Freference/quote",
  );
  assert.equal(requestedMethod, "POST");
  assert.equal(requestedBody, JSON.stringify({ sourceWalletId: "wallet-id" }));
  assert.equal(quote.requiresExplicitConfirmation, true);
  assert.equal(quote.totalAmount, "102");
});
void test("replacement execution is authenticated, scoped and sends no client-selected settlement amounts", async () => {
  const result = await executeClientTontineReplacement(
    { apiBaseUrl: "https://api.example.test", accessToken: "test-token", payerWalletId: "wallet" },
    "tontine/reference",
    "decision/reference",
    (url, init) => {
      assert.equal(
        url,
        "https://api.example.test/v1/tontines/tontine%2Freference/replacement-decisions/decision%2Freference/execute",
      );
      assert.equal(init?.method, "POST");
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer test-token");
      assert.equal(init.body, "{}");
      return Promise.resolve(
        new Response(
          JSON.stringify({
            decisionReference: "decision/reference",
            status: "REQUIRES_MANUAL_REVIEW",
            reviewReference: "review",
          }),
          { status: 200 },
        ),
      );
    },
  );
  assert.equal(result.status, "REQUIRES_MANUAL_REVIEW");
});

void test("part rotation endpoints send share references through authenticated scoped requests", async () => {
  for (const [send, suffix] of [
    [proposeClientTontineInitialShareRotation, "initial-share-rotation-proposals"],
    [proposeClientTontineShareRotationSwap, "share-rotation-swap-proposals"],
  ] as const) {
    const body = {
      shareReferences: ["tns_one", "tns_two"],
      expiresAt: "2030-01-01T00:00:00.000Z",
      reason: "Accord pour déplacer les tours",
    };
    await send(
      {
        apiBaseUrl: "https://api.example.test",
        accessToken: "test-token",
        payerWalletId: "wallet",
      },
      "tontine/reference",
      body,
      (url, init) => {
        assert.equal(url, `https://api.example.test/v1/tontines/tontine%2Freference/${suffix}`);
        assert.equal(init?.method, "POST");
        assert.equal(new Headers(init.headers).get("authorization"), "Bearer test-token");
        assert.equal(typeof init.body, "string");
        assert.deepEqual(JSON.parse(typeof init.body === "string" ? init.body : ""), body);
        return Promise.resolve(
          new Response(JSON.stringify({ publicReference: "decision", status: "VOTING" }), {
            status: 200,
          }),
        );
      },
    );
  }
});

void test("tontine dispute evidence uses the scoped member endpoint", async () => {
  let requestUrl = "";
  let requestBody = "";
  await attachClientTontineDisputeEvidence(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    "dispute/reference",
    { financialDocumentReference: "document/reference", description: "Reçu" },
    (input: URL | RequestInfo, init?: RequestInit) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestBody = typeof init?.body === "string" ? init.body : "";
      return Promise.resolve(
        new Response(JSON.stringify({ publicReference: "evidence" }), { status: 200 }),
      );
    },
  );
  assert.equal(
    requestUrl,
    "https://api.example.test/v1/tontines/tontine%2Freference/disputes/dispute%2Freference/evidence",
  );
  assert.equal(
    requestBody,
    JSON.stringify({ financialDocumentReference: "document/reference", description: "Reçu" }),
  );
});

void test("tontine dispute evidence history remains scoped to its dispute", async () => {
  let requestUrl = "";
  await listClientTontineDisputeEvidence(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    "dispute/reference",
    (input: URL | RequestInfo) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return Promise.resolve(new Response("[]", { status: 200 }));
    },
  );
  assert.equal(
    requestUrl,
    "https://api.example.test/v1/tontines/tontine%2Freference/disputes/dispute%2Freference/evidence",
  );
});

void test("tontine shared parts and incident evidence retain their scoped API routes", async () => {
  const requests: { url: string; body: string }[] = [];
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "access-token",
    payerWalletId: "wallet",
  };
  const fetcher = (input: URL | RequestInfo, init?: RequestInit) => {
    requests.push({
      url: typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url,
      body: typeof init?.body === "string" ? init.body : "",
    });
    return Promise.resolve(
      new Response(JSON.stringify({ publicReference: "reference" }), { status: 200 }),
    );
  };
  await createClientTontineParticipationShare(
    session,
    "tontine/reference",
    { payoutMode: "SHARED", holderHandles: ["amina", "fatou"], allocationBps: [5_000, 5_000] },
    fetcher,
  );
  await attachClientTontineMemberIncidentEvidence(
    session,
    "tontine/reference",
    "incident/reference",
    { secureDocumentReference: "secure_doc_123456" },
    fetcher,
  );
  const [partRequest, evidenceRequest] = requests;
  if (partRequest === undefined || evidenceRequest === undefined)
    assert.fail("Les requêtes Tontine sont incomplètes");
  assert.equal(
    partRequest.url,
    "https://api.example.test/v1/tontines/tontine%2Freference/participation-shares",
  );
  assert.equal(
    partRequest.body,
    JSON.stringify({
      payoutMode: "SHARED",
      holderHandles: ["amina", "fatou"],
      allocationBps: [5_000, 5_000],
    }),
  );
  assert.equal(
    evidenceRequest.url,
    "https://api.example.test/v1/tontines/tontine%2Freference/member-incidents/incident%2Freference/evidence",
  );
});

void test("tontine invitations use the authenticated self-service route", async () => {
  let requestUrl = "";
  const invitations = await listClientTontineInvitations(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    (input: URL | RequestInfo) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
    },
  );
  assert.deepEqual(invitations, []);
  assert.equal(requestUrl, "https://api.example.test/v1/tontines/invitations/me");
});

void test("tontine creators can list only their pending invitations", async () => {
  let requestUrl = "";
  await listClientSentTontineInvitations(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    (input: URL | RequestInfo) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
    },
  );
  assert.equal(requestUrl, "https://api.example.test/v1/tontines/tontine%2Freference/invitations");
});

void test("only the invitation issuer route can revoke a pending tontine invitation", async () => {
  let requestUrl = "";
  const response = await revokeClientTontineInvitation(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    "invitation/reference",
    (input: URL | RequestInfo) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            publicReference: "invitation/reference",
            status: "REVOKED",
            revokedAt: "2026-01-01T00:00:00.000Z",
          }),
          { status: 200 },
        ),
      );
    },
  );
  assert.equal(
    requestUrl,
    "https://api.example.test/v1/tontines/tontine%2Freference/invitations/invitation%2Freference/revoke",
  );
  assert.equal(response.status, "REVOKED");
});

void test("tontine start readiness remains a read-only creator preflight", async () => {
  let requestUrl = "";
  let requestMethod = "";
  const readiness = await getClientTontineStartReadiness(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    (input: URL | RequestInfo, init?: RequestInit) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestMethod = String(init?.method);
      return Promise.resolve(
        new Response(
          JSON.stringify({
            executable: false,
            requirements: { currentMemberConsentReady: true, currentMemberKycReady: false },
          }),
          { status: 200 },
        ),
      );
    },
  );
  assert.equal(
    requestUrl,
    "https://api.example.test/v1/tontines/tontine%2Freference/start-readiness",
  );
  assert.equal(requestMethod, "GET");
  assert.equal(readiness.executable, false);
  assert.equal(readiness.requirements.currentMemberConsentReady, true);
  assert.equal(readiness.requirements.currentMemberKycReady, false);
});

void test("initial tontine rotation proposal sends every member in the selected order", async () => {
  let requestUrl = "";
  let requestBody = "";
  await proposeClientTontineInitialRotation(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    { memberHandles: ["mariama", "souleymane"], expiresAt: "2027-01-01T00:00:00.000Z" },
    (input: URL | RequestInfo, init?: RequestInit) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      requestBody = typeof init?.body === "string" ? init.body : "";
      return Promise.resolve(
        new Response(
          JSON.stringify({
            publicReference: "decision",
            type: "INITIAL_ROTATION",
            status: "VOTING",
            expiresAt: "2027-01-01T00:00:00.000Z",
            createdAt: "2026-01-01T00:00:00.000Z",
          }),
          { status: 200 },
        ),
      );
    },
  );
  assert.equal(
    requestUrl,
    "https://api.example.test/v1/tontines/tontine%2Freference/initial-rotation-proposals",
  );
  assert.equal(
    requestBody,
    JSON.stringify({
      memberHandles: ["mariama", "souleymane"],
      expiresAt: "2027-01-01T00:00:00.000Z",
    }),
  );
});

void test("tontine draft creation and activation use separate authenticated operations", async () => {
  const urls: string[] = [];
  const fetcher = (input: URL | RequestInfo) => {
    urls.push(
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url,
    );
    return Promise.resolve(
      new Response(
        JSON.stringify({
          publicReference: "tontine",
          status: "ACTIVE",
          startDate: "2027-01-01T00:00:00.000Z",
        }),
        { status: 200 },
      ),
    );
  };
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "access-token",
    payerWalletId: "wallet",
  };
  await createClientTontineDraft(
    session,
    {
      name: "Solidarité",
      type: "ROTATING_STANDARD",
      countryCode: "ML",
      currencyCode: "XOF",
      contributionAmount: "1000",
      frequency: "MONTHLY",
      memberTargetCount: 3,
      minMemberCount: 2,
      maxMemberCount: 5,
      startDate: "2027-01-01T00:00:00.000Z",
      contributionDueTime: "09:00",
      gracePeriodMinutes: 60,
      rotationMethod: "FIXED_ORDER",
      termsVersion: "v1",
      environment: "SANDBOX",
    },
    fetcher,
  );
  await startClientTontine(session, "tontine/reference", fetcher);
  assert.deepEqual(urls, [
    "https://api.example.test/v1/tontines",
    "https://api.example.test/v1/tontines/tontine%2Freference/start",
  ]);
});

void test("tontine exit and payout readiness retain the scoped group reference", async () => {
  const requests: { url: string; body: string }[] = [];
  const fetcher = (input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push({ url, body: typeof init?.body === "string" ? init.body : "" });
    return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
  };
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "access-token",
    payerWalletId: "wallet",
  };
  await requestClientTontineExit(session, "tontine/reference", "Je dois quitter.", fetcher);
  await getClientTontinePayoutReadiness(session, "tontine/reference", 2, fetcher);
  assert.equal(
    requests[0]?.url,
    "https://api.example.test/v1/tontines/tontine%2Freference/membership/exit-requests",
  );
  assert.equal(requests[0].body, JSON.stringify({ reason: "Je dois quitter." }));
  assert.equal(
    requests[1]?.url,
    "https://api.example.test/v1/tontines/tontine%2Freference/rounds/2/payout-readiness",
  );
});

void test("tontine administration contracts remain scoped to the group", async () => {
  const urls: string[] = [];
  const fetcher = (input: URL | RequestInfo) => {
    urls.push(
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url,
    );
    return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
  };
  const session = {
    apiBaseUrl: "https://api.example.test",
    accessToken: "access-token",
    payerWalletId: "wallet",
  };
  await getClientTontineMetrics(session, "tontine/reference", fetcher);
  await getClientTontineAudit(session, "tontine/reference", fetcher);
  await inviteClientTontineMember(
    session,
    "tontine/reference",
    { recipientHandle: "mariama", expiresAt: "2027-01-01T00:00:00.000Z" },
    fetcher,
  );
  await proposeClientTontineLifecycle(
    session,
    "tontine/reference",
    { action: "PAUSE", expiresAt: "2027-01-01T00:00:00.000Z" },
    fetcher,
  );
  assert.deepEqual(urls, [
    "https://api.example.test/v1/tontines/tontine%2Freference/metrics",
    "https://api.example.test/v1/tontines/tontine%2Freference/audit",
    "https://api.example.test/v1/tontines/tontine%2Freference/invitations",
    "https://api.example.test/v1/tontines/tontine%2Freference/lifecycle-proposals",
  ]);
});

void test("tontine detail uses its dedicated route rather than the compact list shape", async () => {
  let requestUrl = "";
  await getClientTontine(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    (input: URL | RequestInfo) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return Promise.resolve(new Response(JSON.stringify({}), { status: 200 }));
    },
  );
  assert.equal(requestUrl, "https://api.example.test/v1/tontines/tontine%2Freference");
});

void test("tontine contribution schedule uses the member schedule route", async () => {
  let requestUrl = "";
  await getClientTontineContributionSchedule(
    {
      apiBaseUrl: "https://api.example.test",
      accessToken: "access-token",
      payerWalletId: "wallet",
    },
    "tontine/reference",
    (input: URL | RequestInfo) => {
      requestUrl =
        typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
    },
  );
  assert.equal(
    requestUrl,
    "https://api.example.test/v1/tontines/tontine%2Freference/contributions/me",
  );
});
