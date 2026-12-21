import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  acceptClientPaymentRequest,
  cancelClientTransfer,
  cancelClientPaymentRequest,
  createMansaTransfer,
  createClientPaymentRequest,
  createScheduledTransfer,
  createClientPaymentRequestIdempotencyKey,
  declineClientPaymentRequest,
  createTransferIdempotencyKey,
  getClientTransferReceipts,
  getClientTransfer,
  getClientTransfers,
  majorAmountToMinor,
  quoteMansaTransfer,
  reconfirmReviewedMansaTransfer,
  reconcileMansaTransfer,
  reportClientBeneficiary,
  reconcileClientPaymentRequest,
  transferEstimatedCompletionLabel,
  transferStatusLabel,
  transitionScheduledTransfer,
  updateClientBeneficiary,
  getClientBeneficiaries,
  getClientPaymentRequests,
  getScheduledTransfers,
} from "../src/api/transfers";

void test("transfer history uses the authenticated self-service endpoint", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  assert.deepEqual(await getClientTransfers(session, fetcher), []);
  assert.equal(requestUrl, "https://api.mansa.test/v1/transfers/me");
});

void test("a transfer detail remains scoped to the authenticated client", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  const fetcher = ((input: URL | RequestInfo) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;
  await getClientTransfer(session, "00000000-0000-4000-8000-000000000001", fetcher);
  assert.equal(
    requestUrl,
    "https://api.mansa.test/v1/transfers/me/00000000-0000-4000-8000-000000000001",
  );
});

void test("transfer receipts use the authenticated self-service endpoint", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  const fetcher = ((input: URL | RequestInfo) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    return Promise.resolve(
      new Response("[]", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  assert.deepEqual(await getClientTransferReceipts(session, fetcher), []);
  assert.equal(requestUrl, "https://api.mansa.test/v1/transfers/me/receipts");
});

void test("transfer statuses remain forward compatible", () => {
  assert.equal(transferStatusLabel("COMPLETED"), "Terminé");
  assert.equal(transferStatusLabel("PENDING_CONFIRMATION"), "À confirmer");
  assert.equal(transferStatusLabel("UNDER_REVIEW"), "En revue de conformité");
  assert.equal(transferStatusLabel("REJECTED"), "Refusé");
  assert.equal(transferStatusLabel("REVERSED"), "Reversé");
  assert.equal(transferStatusLabel("FUTURE_STATUS"), "FUTURE_STATUS");
});

void test("transfer completion labels preserve unknown server values", () => {
  assert.equal(transferEstimatedCompletionLabel("IMMEDIATE"), "Immédiate");
  assert.equal(transferEstimatedCompletionLabel("NEXT_BANKING_DAY"), "NEXT_BANKING_DAY");
});

void test("transfer preview and confirmation preserve the quoted context", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  const calls: { body: Record<string, unknown>; url: string }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (typeof init?.body !== "string") assert.fail("Transfer request must contain JSON");
    calls.push({ body: JSON.parse(init.body) as Record<string, unknown>, url });
    if (url.endsWith("/quote"))
      return Promise.resolve(
        Response.json({
          senderWallet: { id: "wallet-id" },
          recipient: { username: "recipient", mansaIdentifier: "mansa_recipient", verified: true },
          canProceed: true,
          amount: "5000",
          feeAmount: "20",
          totalDebit: "5020",
        }),
      );
    return Promise.resolve(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  await quoteMansaTransfer(
    session,
    { senderWalletId: "wallet-id", recipientHandle: "recipient", amount: "5000" },
    fetcher,
  );
  await assert.rejects(
    quoteMansaTransfer(
      session,
      {
        senderWalletId: "wallet-id",
        recipientHandle: "another",
        amount: "5000",
      },
      () =>
        Promise.resolve(
          Response.json({
            senderWallet: { id: "wallet-id" },
            recipient: { username: "recipient" },
            amount: "5000",
            feeAmount: "20",
            totalDebit: "5020",
          }),
        ),
    ),
    /ne correspond pas/,
  );
  await createMansaTransfer(
    session,
    {
      senderWalletId: "wallet-id",
      recipientHandle: "mansa_recipient",
      amount: "5000",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: "client-transfer-key",
    },
    fetcher,
  );

  assert.deepEqual(calls, [
    {
      url: "https://api.mansa.test/v1/transfers/mansa/quote",
      body: { senderWalletId: "wallet-id", recipientHandle: "recipient", amount: "5000" },
    },
    {
      url: "https://api.mansa.test/v1/transfers/mansa",
      body: {
        senderWalletId: "wallet-id",
        recipientHandle: "mansa_recipient",
        amount: "5000",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        idempotencyKey: "client-transfer-key",
      },
    },
  ]);
});

void test("approved transfers use a distinct authenticated reconfirmation route", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.ok(init);
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    return Promise.resolve(
      new Response("{}", { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  await reconfirmReviewedMansaTransfer(
    session,
    "00000000-0000-4000-8000-000000000001",
    {
      senderWalletId: "wallet-id",
      recipientHandle: "recipient",
      amount: "5000",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: "review-reconfirm-key",
    },
    fetcher,
  );
  assert.equal(
    requestUrl,
    "https://api.mansa.test/v1/transfers/mansa/00000000-0000-4000-8000-000000000001/reconfirm",
  );
});

void test("only the authenticated client can request transfer cancellation", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let requestUrl = "";
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requestUrl =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.ok(init);
    assert.equal(init.method, "POST");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    return Promise.resolve(
      Response.json({ id: "00000000-0000-4000-8000-000000000001", status: "CANCELLED" }),
    );
  }) as typeof fetch;

  await cancelClientTransfer(session, "00000000-0000-4000-8000-000000000001", fetcher);
  assert.equal(
    requestUrl,
    "https://api.mansa.test/v1/transfers/00000000-0000-4000-8000-000000000001/cancel",
  );
});

void test("transfer cancellation rejects a response for another transfer or status", async () => {
  for (const reply of [
    { id: "other", status: "CANCELLED" },
    { id: "transfer", status: "UNDER_REVIEW" },
  ]) {
    await assert.rejects(
      cancelClientTransfer(privateTransferSession, "transfer", privateTransferReply(reply)),
      /pas été confirmée/u,
    );
  }
});

void test("Mansa transfer submission and recovery share a private transport", async () => {
  const command = {
    senderWalletId: privateTransferSession.payerWalletId,
    recipientHandle: "ami",
    amount: "5000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    idempotencyKey: "transfer-key",
  };
  const fetcher = privateTransferReply({ transfer: null });
  await createMansaTransfer(privateTransferSession, command, (url, init) => {
    assert.equal(new Headers(init?.headers).get("idempotency-key"), command.idempotencyKey);
    return fetcher(url, init);
  });
  await reconcileMansaTransfer(privateTransferSession, command, fetcher);
  await reconfirmReviewedMansaTransfer(privateTransferSession, "transfer", command, fetcher);
  await assert.rejects(
    createMansaTransfer(
      { ...privateTransferSession, apiBaseUrl: "http://api.mansa.test" },
      command,
      () => assert.fail("HTTP distant interdit"),
    ),
  );
});

void test("transfer amounts convert to minor units without floating-point arithmetic", () => {
  assert.equal(majorAmountToMinor("5 000", "XOF"), "5000");
  assert.equal(majorAmountToMinor("12,34", "EUR"), "1234");
  assert.equal(majorAmountToMinor("12,345", "EUR"), null);
  assert.equal(majorAmountToMinor("0", "XOF"), null);
  assert.equal(createTransferIdempotencyKey(1000, 0.25), "client-transfer-rs-9");
});

void test("client payment requests preserve optional amount and use the self-service route", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  let call: { url: string; body: Record<string, unknown> } | null = null;
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (typeof init?.body !== "string") assert.fail("Payment request must contain JSON");
    call = { url, body: JSON.parse(init.body) as Record<string, unknown> };
    return Promise.resolve(
      new Response("{}", { status: 201, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  await createClientPaymentRequest(
    session,
    {
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: "request-key",
      expiresAt: "2026-10-01T00:00:00.000Z",
      reason: "Partage",
    },
    fetcher,
  );

  assert.deepEqual(call, {
    url: "https://api.mansa.test/v1/transfers/payment-requests",
    body: {
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      idempotencyKey: "request-key",
      expiresAt: "2026-10-01T00:00:00.000Z",
      reason: "Partage",
    },
  });
  assert.equal(createClientPaymentRequestIdempotencyKey(1000, 0.25), "client-payment-request-rs-9");
});

void test("payment request decisions use authenticated, reference-scoped routes", async () => {
  const session: ClientSession = {
    accessToken: "access-token",
    apiBaseUrl: "https://api.mansa.test/",
    payerWalletId: "wallet-id",
  };
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (typeof init?.body !== "string") assert.fail("Decision request must contain JSON");
    if (url.endsWith("/accept"))
      assert.equal(new Headers(init.headers).get("idempotency-key"), "accept-key");
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    calls.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
    const status = url.endsWith("/decline")
      ? "DECLINED"
      : url.endsWith("/cancel")
        ? "CANCELLED"
        : "ACCEPTED";
    return Promise.resolve(Response.json({ publicReference: "cpr_reference", status }));
  }) as typeof fetch;

  await acceptClientPaymentRequest(
    session,
    "cpr_reference",
    {
      payerWalletId: "wallet-id",
      idempotencyKey: "accept-key",
      pricingRuleId: "pricing-rule-id",
      amount: "5000",
    },
    fetcher,
  );
  await declineClientPaymentRequest(session, "cpr_reference", fetcher);
  await cancelClientPaymentRequest(session, "cpr_reference", fetcher);

  assert.deepEqual(calls, [
    {
      url: "https://api.mansa.test/v1/transfers/payment-requests/cpr_reference/accept",
      body: {
        payerWalletId: "wallet-id",
        idempotencyKey: "accept-key",
        pricingRuleId: "pricing-rule-id",
        amount: "5000",
      },
    },
    {
      url: "https://api.mansa.test/v1/transfers/payment-requests/cpr_reference/decline",
      body: {},
    },
    {
      url: "https://api.mansa.test/v1/transfers/payment-requests/cpr_reference/cancel",
      body: {},
    },
  ]);
});

const privateTransferSession: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet-id",
};

void test("a beneficiary report needs a valid reference linked to the requested beneficiary", async () => {
  const command = {
    reason: "Signalement test",
    countryCode: "ML",
    environment: "test",
    locale: "fr-FR",
  };
  const publicReference = `cbr_${"a".repeat(32)}`;
  const id = "beneficiary";
  assert.deepEqual(
    await reportClientBeneficiary(
      privateTransferSession,
      id,
      command,
      privateTransferReply({ beneficiaryId: id, publicReference }),
    ),
    { publicReference },
  );
  for (const payload of [
    { beneficiaryId: "other", publicReference },
    { beneficiaryId: id, publicReference: "invalid" },
  ]) {
    await assert.rejects(
      reportClientBeneficiary(privateTransferSession, id, command, privateTransferReply(payload)),
      /pas été confirmé/u,
    );
  }
});

function privateTransferReply(value: unknown): typeof fetch {
  return (_input, init) => {
    assert.ok(init);
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal);
    return Promise.resolve(Response.json(value));
  };
}

void test("scheduled actions confirm both the requested reference and state", async () => {
  for (const [action, status] of [
    ["pause", "PAUSED"],
    ["resume", "ACTIVE"],
    ["cancel", "CANCELLED"],
  ] as const) {
    const confirmed = { publicReference: "schedule", status };
    assert.deepEqual(
      await transitionScheduledTransfer(
        privateTransferSession,
        "schedule",
        action,
        privateTransferReply(confirmed),
      ),
      confirmed,
    );
    for (const reply of [
      { ...confirmed, publicReference: "other" },
      { ...confirmed, status: "UNKNOWN" },
    ]) {
      await assert.rejects(
        transitionScheduledTransfer(
          privateTransferSession,
          "schedule",
          action,
          privateTransferReply(reply),
        ),
        /pas été confirmé/,
      );
    }
  }
});

void test("beneficiary changes require confirmation of the submitted fields", async () => {
  const command = { nickname: "  Ami  ", status: "BLOCKED", isFavorite: false } as const;
  const confirmed = { id: "beneficiary", nickname: "Ami", status: "BLOCKED", isFavorite: false };
  assert.deepEqual(
    await updateClientBeneficiary(
      privateTransferSession,
      "beneficiary",
      command,
      privateTransferReply(confirmed),
    ),
    confirmed,
  );
  for (const patch of [
    { id: "other" },
    { nickname: "Autre" },
    { status: "ACTIVE" },
    { isFavorite: true },
  ]) {
    await assert.rejects(
      updateClientBeneficiary(
        privateTransferSession,
        "beneficiary",
        command,
        privateTransferReply({ ...confirmed, ...patch }),
      ),
      /pas été confirmée/,
    );
  }
});

void test("payment decisions reject incorrect confirmations", async () => {
  await assert.rejects(
    declineClientPaymentRequest(
      privateTransferSession,
      "request",
      privateTransferReply({ publicReference: "request", status: "PENDING" }),
    ),
    /pas été confirmé/,
  );
  await assert.rejects(
    cancelClientPaymentRequest(
      privateTransferSession,
      "request",
      privateTransferReply({ publicReference: "other", status: "CANCELLED" }),
    ),
    /pas été confirmée/,
  );
});

void test("private transfer lists reject insecure remote destinations before sending credentials", async () => {
  const session = { ...privateTransferSession, apiBaseUrl: "http://api.mansa.test" };
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls += 1;
    return Promise.resolve(Response.json([]));
  };
  for (const list of [getClientBeneficiaries, getClientPaymentRequests, getScheduledTransfers]) {
    await assert.rejects(list(session, fetcher));
  }
  assert.equal(calls, 0);
});

void test("creation, recovery and acceptance use the same private transport", async () => {
  const session = privateTransferSession;
  const schedule = {
    senderWalletId: session.payerWalletId,
    recipientHandle: "ami",
    amount: "5000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    idempotencyKey: "schedule-key",
    frequency: "MONTHLY",
    firstExecutionAt: "2027-01-01T10:00:00.000Z",
  } as const;
  const request = { ...schedule, expiresAt: schedule.firstExecutionAt };
  const payment = {
    payerWalletId: session.payerWalletId,
    pricingRuleId: "rule",
    idempotencyKey: "accept-key",
  };
  const operations = [
    (s: ClientSession, fetcher: typeof fetch) => createScheduledTransfer(s, schedule, fetcher),
    (s: ClientSession, fetcher: typeof fetch) => createClientPaymentRequest(s, request, fetcher),
    (s: ClientSession, fetcher: typeof fetch) => reconcileClientPaymentRequest(s, request, fetcher),
    (s: ClientSession, fetcher: typeof fetch) =>
      acceptClientPaymentRequest(s, "request", payment, fetcher),
  ];
  for (const operation of operations) {
    await operation(session, privateTransferReply({}));
    await assert.rejects(
      operation({ ...session, apiBaseUrl: "http://api.mansa.test" }, () =>
        assert.fail("Un appel non sécurisé ne doit pas être envoyé"),
      ),
    );
  }
});
