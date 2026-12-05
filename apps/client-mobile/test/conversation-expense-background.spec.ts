import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  getConversationExpenses,
  getConversationTransfers,
  getOwnPaymentConversation,
} from "../src/api/payment-conversations";
import {
  conversationBackgrounds,
  parseConversationBackground,
} from "../src/theme/conversation-background";
import { conversationTimeline } from "../src/utils/conversation-timeline";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "wallet",
};
const reference = `pcv_${"a".repeat(32)}`;
void test("thread recovery reads the exact reference with private transport and refuses a substituted thread", async () => {
  const thread = { publicReference: reference, kind: "GROUP", participants: [] };
  assert.deepEqual(
    await getOwnPaymentConversation(session, reference, (url, init) => {
      assert.equal(url, `https://api.mansa.test/v1/payment-conversations/me/thread/${reference}`);
      assert.equal(init?.cache, "no-store");
      return Promise.resolve(Response.json(thread));
    }),
    thread,
  );
  await assert.rejects(
    getOwnPaymentConversation(session, reference, () =>
      Promise.resolve(Response.json({ ...thread, publicReference: `pcv_${"b".repeat(32)}` })),
    ),
    /référence/u,
  );
});
const expense = {
  publicReference: `exp_${"b".repeat(32)}`,
  totalAmount: "9007199254740993",
  currencyCode: "XOF",
  status: "OPEN",
  createdAt: "2030-01-02T00:00:00Z",
  myPart: { amount: "250", status: "PENDING" },
};

void test("returning to one expense refuses a newer card and accepts only its exact reference", async () => {
  const target = expense.publicReference;
  const cards = await getConversationExpenses(
    session,
    reference,
    (url, init) => {
      assert.equal(
        url,
        `https://api.mansa.test/v1/payment-conversations/${reference}/expense-shares?expenseReference=${target}`,
      );
      assert.equal(init?.cache, "no-store");
      return Promise.resolve(Response.json([expense]));
    },
    target,
  );
  assert.deepEqual(cards, [expense]);
  await assert.rejects(
    getConversationExpenses(
      session,
      reference,
      () =>
        Promise.resolve(Response.json([{ ...expense, publicReference: `exp_${"d".repeat(32)}` }])),
      target,
    ),
    /référence/u,
  );
});

void test("only a pending own part in an open share can route to a payment request", async () => {
  const requestReference = `cpr_${"c".repeat(32)}`;
  const payable = { ...expense, myPart: { ...expense.myPart, requestReference } };
  const read = (value: unknown) =>
    getConversationExpenses(session, reference, () => Promise.resolve(Response.json([value])));
  assert.equal((await read(payable))[0]?.myPart?.requestReference, requestReference);
  for (const blocked of [
    { ...payable, status: "CANCELLED" },
    { ...payable, myPart: { ...payable.myPart, status: "PAID" } },
    { ...payable, myPart: { ...payable.myPart, requestReference: "mansa://wrong" } },
  ])
    assert.equal((await read(blocked))[0]?.myPart?.requestReference, undefined);
});

void test("the return read displays the settled part even if a stale request reference is present", async () => {
  const requestReference = `cpr_${"c".repeat(32)}`;
  const [returned] = await getConversationExpenses(
    session,
    reference,
    (_url, init) => {
      assert.equal(init?.method, "GET");
      return Promise.resolve(
        Response.json([
          { ...expense, myPart: { ...expense.myPart, status: "PAID", requestReference } },
        ]),
      );
    },
    expense.publicReference,
  );
  assert.equal(returned?.publicReference, expense.publicReference);
  assert.deepEqual(returned.myPart, { amount: expense.myPart.amount, status: "PAID" });
});

void test("a receipt in the expense detail can belong only to a paid part and a transfer", async () => {
  const receipt = {
    id: "11111111-1111-4111-8111-111111111111",
    reference: `trr_${"c".repeat(32)}`,
    operationReference: `trf_${"d".repeat(32)}`,
  };
  const read = async (status: string, link: unknown) =>
    (
      await getConversationExpenses(session, reference, () =>
        Promise.resolve(
          Response.json([{ ...expense, myPart: { ...expense.myPart, status, receipt: link } }]),
        ),
      )
    )[0]?.myPart?.receipt;
  assert.deepEqual(await read("PAID", receipt), receipt);
  assert.equal(await read("PENDING", receipt), undefined);
  assert.equal(
    await read("PAID", { ...receipt, operationReference: expense.publicReference }),
    undefined,
  );
});

void test("group cards show only coherent aggregate progress", async () => {
  const load = (progress: unknown) =>
    getConversationExpenses(session, reference, () =>
      Promise.resolve(Response.json([{ ...expense, progress }])),
    );
  assert.deepEqual(
    (await load({ total: 4, paid: 2, pending: 1, names: ["ignored"] }))[0]?.progress,
    {
      total: 4,
      paid: 2,
      pending: 1,
    },
  );
  assert.equal((await load({ total: 4, paid: 4, pending: 1 }))[0]?.progress, undefined);
  assert.equal((await load({ total: 0, paid: 0, pending: 0 }))[0]?.progress, undefined);
  const breakdown = { awaitingPayment: 1, unsent: 1, guests: 1, expired: 1 };
  const progress = { total: 6, paid: 2, pending: 3 };
  assert.deepEqual((await load({ ...progress, ...breakdown }))[0]?.progress, {
    ...progress,
    breakdown,
  });
  assert.deepEqual((await load({ ...progress, ...breakdown, guests: 2 }))[0]?.progress, progress);
  assert.deepEqual((await load({ ...progress, ...breakdown, expired: 2 }))[0]?.progress, progress);
});

void test("the management action requires an explicit server-provided ownership flag", async () => {
  for (const canManage of [true, false, "true", 1]) {
    const [card] = await getConversationExpenses(session, reference, () =>
      Promise.resolve(Response.json([{ ...expense, canManage }])),
    );
    assert.equal(card?.canManage, canManage === true ? true : undefined);
  }
});

void test("several virements from the same thread are returned and merged without creating messages", async () => {
  const first = {
    publicReference: `trf_${"c".repeat(32)}`,
    createdAt: "2030-01-01T00:00:00Z",
    direction: "SENT",
    status: "COMPLETED",
    type: "MANSA_TO_MANSA",
    amount: "500",
    currencyCode: "XOF",
    receipt: { id: "11111111-1111-4111-8111-111111111111", reference: `trr_${"1".repeat(32)}` },
  };
  const second = {
    ...first,
    publicReference: `pay_${"d".repeat(32)}`,
    type: "INTERNAL",
    direction: "RECEIVED",
    createdAt: "2030-01-03T00:00:00Z",
  };
  const rows = await getConversationTransfers(session, reference, (url, init) => {
    assert.equal(url, `https://api.mansa.test/v1/payment-conversations/${reference}/transfers`);
    assert.equal(init?.method, "GET");
    return Promise.resolve(Response.json([second, first]));
  });
  assert.deepEqual(
    conversationTimeline([], [expense], rows).map((entry) => entry.id),
    [first.publicReference, expense.publicReference, second.publicReference],
  );
  assert.deepEqual(
    rows.find((row) => row.publicReference === first.publicReference)?.receipt,
    first.receipt,
  );
  assert.equal(
    rows.find((row) => row.publicReference === second.publicReference)?.receipt,
    undefined,
  );
});

void test("validated expense cards fit chronologically between encrypted messages", async () => {
  const expenses = await getConversationExpenses(session, reference, (url, init) => {
    assert.equal(
      url,
      `https://api.mansa.test/v1/payment-conversations/${reference}/expense-shares`,
    );
    assert.equal(init?.method, "GET");
    return Promise.resolve(Response.json([expense]));
  });
  assert.deepEqual(
    conversationTimeline(
      [
        { id: "after", createdAt: "2030-01-03T00:00:00Z", text: "Après" },
        { id: "before", createdAt: "2030-01-01T00:00:00Z", text: "Avant" },
      ],
      expenses,
    ).map((entry) => entry.id),
    ["before", expense.publicReference, "after"],
  );
  await assert.rejects(
    getConversationExpenses(session, reference, () =>
      Promise.resolve(
        Response.json([{ ...expense, myPart: { amount: "9007199254740994", status: "PENDING" } }]),
      ),
    ),
  );
});

void test("a conversation palette uses distinct approved presets and falls back safely", () => {
  assert.equal(new Set(conversationBackgrounds.map((item) => item.id)).size, 12);
  assert.equal(parseConversationBackground("lagoon"), "lagoon");
  assert.equal(parseConversationBackground("file:///outside.jpg"), "default");
});

void test("settlement return carries the exact conversation reference and reloads its financial cards", () => {
  const screen = (name: string) =>
    readFileSync(new URL(`../src/screens/${name}.tsx`, import.meta.url), "utf8");
  const payments = screen("PaymentsScreen");
  assert.match(
    payments,
    /setExpenseReturnThread\(\{ conversationReference, expenseReference \}\)/u,
  );
  assert.match(payments, /setExpenseToReopen\(expenseReturnThread\)/u);
  assert.match(payments, /setConversationToReopen\(expenseReturnThread\.conversationReference\)/u);
  assert.match(screen("PaymentRequestScreen"), /onPress=\{onReturnToConversation\}/u);
  const conversations = screen("ConversationsScreen");
  assert.match(
    conversations,
    /onOpenExpenseRequest\(payableReference, operation\.value\.publicReference\)/u,
  );
  assert.match(
    conversations,
    /items\.find\(\(item\) => item\.publicReference === conversationToReopen\)/u,
  );
  assert.match(conversations, /void openConversation\(conversation\)/u);
  assert.match(conversations, /getOwnPaymentConversation\(session, conversationToReopen\)/u);
  assert.match(conversations, /getConversationExpenses\(session, selectedReference\)/u);
});

void test("a split opened from a group preserves both the group and the return thread", () => {
  const screen = (name: string) =>
    readFileSync(new URL(`../src/screens/${name}.tsx`, import.meta.url), "utf8");
  assert.match(
    screen("ConversationsScreen"),
    /onSplitExpenseGroup\(\s*selected\.expenseGroup\.publicReference,\s*selected\.publicReference,?\s*\)/u,
  );
  assert.match(
    screen("PaymentsScreen"),
    /setConversationToReopen\(expenseGroupReturnConversation\)/u,
  );
  const composer = screen("ExpenseShareScreen");
  assert.match(
    composer,
    /effectiveGroupReference = conversationGroupReference \?\? selectedGroupReference/u,
  );
  assert.match(composer, /expenseGroupReference: effectiveGroupReference/u);
  assert.match(composer, /onPress=\{onReturnFromGroupExpense\}/u);
});

void test("opening owner tracking binds the selected share and the origin thread", () => {
  const screen = (name: string) =>
    readFileSync(new URL(`../src/screens/${name}.tsx`, import.meta.url), "utf8");
  assert.match(
    screen("ConversationsScreen"),
    /onManageExpense\(reference, selected\.publicReference\)/u,
  );
  assert.match(
    screen("PaymentsScreen"),
    /setTrackedExpenseReference\(reference\);\s+setExpenseGroupReturnConversation\(conversationReference\)/u,
  );
  assert.match(
    screen("ExpenseShareScreen"),
    /getOwnedExpenseShare\(session, trackedExpenseReference\)/u,
  );
});

void test("financial refresh neither resends a payment nor replaces the encrypted thread or draft", () => {
  const source = readFileSync(
    new URL("../src/screens/ConversationsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    source,
    /<RefreshControl\s+refreshing=\{operationsRefreshing\}\s+onRefresh=\{refreshOperations\}/u,
  );
  const start = source.indexOf("const expensesRead =");
  const end = source.indexOf("const apiBaseUrl =");
  assert.ok(start > 0 && end > start);
  const refresh = source.slice(start, end);
  assert.match(refresh, /getConversationExpenses\(session, selectedReference\)/u);
  assert.match(refresh, /directThread\s*\? getConversationTransfers/u);
  assert.doesNotMatch(
    refresh,
    /setMessages|setDraft|sendEncryptedConversationMessage|submitRequestAcceptance/u,
  );
});
