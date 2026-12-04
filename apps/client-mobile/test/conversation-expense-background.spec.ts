import assert from "node:assert/strict";
import test from "node:test";
import { getConversationExpenses } from "../src/api/payment-conversations";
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
const expense = {
  publicReference: `exp_${"b".repeat(32)}`,
  totalAmount: "9007199254740993",
  currencyCode: "XOF",
  status: "OPEN",
  createdAt: "2030-01-02T00:00:00Z",
  myPart: { amount: "250", status: "PENDING" },
};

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
