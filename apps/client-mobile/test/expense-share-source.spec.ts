import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session.js";
import {
  createExpenseShare,
  listExpenseShares,
  reconcileExpenseShare,
} from "../src/api/transfers.js";
import {
  expenseCollectionStatus,
  filterExpenseShares,
  summarizeExpenseShare,
} from "../src/api/expense-share-summary.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};
const input = {
  sourceTransactionId: "00000000-0000-4000-8000-000000000001",
  totalAmount: "1200",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  participants: [{ participantRef: "amina", amount: "600" }],
};
const participant = {
  ...input.participants[0],
  id: "participant",
  status: "PENDING",
  reminderCount: 0,
  lastRemindedAt: null,
};
const confirmation = {
  ...input,
  publicReference: `exp_${"a".repeat(32)}`,
  status: "OPEN",
  participants: [participant],
};

void test("history filters normalize handles and keep the source-linked share visible", async () => {
  const finished = {
    ...confirmation,
    publicReference: `exp_${"b".repeat(32)}`,
    sourceTransactionId: null,
    status: "CANCELLED",
    participants: [{ ...participant, participantRef: "moussa" }],
  };
  const shares = await listExpenseShares(session, () =>
    Promise.resolve(Response.json([confirmation, finished])),
  );
  assert.deepEqual(
    filterExpenseShares(shares, "open", " @AMINA ").map((item) => item.publicReference),
    [confirmation.publicReference],
  );
  assert.deepEqual(
    filterExpenseShares(shares, "finished", "").map((item) => item.publicReference),
    [finished.publicReference],
  );
  assert.deepEqual(
    filterExpenseShares(shares, "finished", "aucun", input.sourceTransactionId).map(
      (item) => item.publicReference,
    ),
    [confirmation.publicReference],
  );
});

void test("standalone recovery uses only the verification endpoint and rejects changed shares", async () => {
  const { sourceTransactionId: source, ...rest } = input;
  assert.ok(source);
  const command = { ...rest, clientRequestKey: `esh_${"1".repeat(32)}` };
  const share = { ...confirmation, sourceTransactionId: null };
  const fetcher =
    (reply: unknown): typeof fetch =>
    (url) => {
      assert.equal(url, "https://api.mansa.test/v1/transfers/expense-shares/reconcile");
      return Promise.resolve(Response.json(reply));
    };
  assert.equal(await reconcileExpenseShare(session, command, fetcher({ share: null })), null);
  assert.equal(
    (await reconcileExpenseShare(session, command, fetcher({ share })))?.publicReference,
    share.publicReference,
  );
  await assert.rejects(
    reconcileExpenseShare(session, command, fetcher({ share: { ...share, totalAmount: "2000" } })),
  );
});

void test("a transaction-linked expense share sends only the selected transaction identifier", async () => {
  let payload: unknown = null;
  const fetcher = ((_input: URL | RequestInfo, init?: RequestInit) => {
    if (typeof init?.body !== "string") throw new Error("Expected a JSON request body");
    payload = JSON.parse(init.body) as unknown;
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    return Promise.resolve(Response.json(confirmation));
  }) as typeof fetch;

  await createExpenseShare(
    session,
    {
      sourceTransactionId: "00000000-0000-4000-8000-000000000001",
      totalAmount: "1200",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      participants: [{ participantRef: "amina", amount: "600" }],
    },
    fetcher,
  );

  assert.deepEqual(payload, {
    sourceTransactionId: "00000000-0000-4000-8000-000000000001",
    totalAmount: "1200",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    participants: [{ participantRef: "amina", amount: "600" }],
  });
});

void test("history rejects corrupt amounts and keeps exact paid, outstanding and unsent totals", async () => {
  const share = {
    ...confirmation,
    totalAmount: "9007199254740999",
    participants: [
      { ...participant, amount: "9007199254740993", status: "PAID" },
      {
        ...participant,
        id: "unpaid",
        participantRef: "b",
        amount: "2",
        paymentRequestPublicReference: "request",
      },
      { ...participant, id: "unsent", participantRef: "c", amount: "1" },
    ],
  };
  const load = (value: unknown) =>
    listExpenseShares(session, () => Promise.resolve(Response.json([value])));
  const [parsed] = await load(share);
  assert.ok(parsed);
  assert.deepEqual(summarizeExpenseShare(parsed), {
    paid: 9007199254740993n,
    awaitingPayment: 2n,
    unsent: 1n,
    guestOutstanding: 0n,
    inactive: 0n,
    creatorAmount: 3n,
  });
  assert.equal(summarizeExpenseShare({ ...parsed, status: "CLOSED" }).inactive, 3n);
  await assert.rejects(load({ ...share, totalAmount: "12" }));
  await assert.rejects(load({ ...share, participants: [{ ...participant, amount: "1.5" }] }));
});

void test("collection status distinguishes guest amounts, partial settlement and closing without payment", async () => {
  const guest = { ...participant, id: "guest", participantRef: "ami", userId: null, amount: "300" };
  const raw = {
    ...confirmation,
    participants: [
      guest,
      { ...participant, userId: "member", paymentRequestPublicReference: "request" },
    ],
  };
  const [share] = await listExpenseShares(session, () => Promise.resolve(Response.json([raw])));
  assert.ok(share);
  assert.equal(expenseCollectionStatus(share), "REQUESTED");
  assert.equal(summarizeExpenseShare(share).guestOutstanding, 300n);
  const paid = share.participants.map((part) =>
    part.userId === null ? part : { ...part, status: "PAID" },
  );
  assert.equal(expenseCollectionStatus({ ...share, participants: paid }), "PARTIALLY_PAID");
  assert.equal(expenseCollectionStatus({ ...share, status: "CLOSED" }), "CLOSED_UNPAID");
  assert.equal(
    expenseCollectionStatus({ ...share, status: "CANCELLED", participants: paid }),
    "CANCELLED",
  );
  assert.equal(
    expenseCollectionStatus({
      ...share,
      participants: share.participants.map((part) => ({ ...part, status: "EXPIRED" })),
    }),
    "EXPIRED",
  );
});

void test("a mismatched or incomplete share is never confirmed to the caller", async () => {
  for (const response of [
    {},
    { ...confirmation, sourceTransactionId: "other" },
    { ...confirmation, totalAmount: "1201" },
    { ...confirmation, participants: [{ participantRef: "amina", amount: "601" }] },
  ]) {
    await assert.rejects(
      createExpenseShare(session, input, () => Promise.resolve(Response.json(response))),
      /non confirmée/,
    );
  }
});
