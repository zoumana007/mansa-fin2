import assert from "node:assert/strict";
import test from "node:test";
import type { ExpenseShare } from "../src/api/transfers";
import { summarizeOwnedShare } from "../src/utils/expense-share-analysis";

test("owned share totals count only unique paid parts and sent pending requests", () => {
  const paid = { id: "paid", participantRef: "a", amount: "9007199254740993", status: "PAID", userId: "a", reminderCount: 0, lastRemindedAt: null };
  const share: ExpenseShare = {
    publicReference: "share", sourceTransactionId: "transaction", totalAmount: "9007199254750993",
    currencyCode: "XOF", description: null, status: "OPEN",
    participants: [
      paid, paid,
      { ...paid, id: "pending", status: "PENDING", amount: "5000", paymentRequestPublicReference: "request" },
      { ...paid, id: "unsent", status: "PENDING", amount: "2000" },
      { ...paid, id: "refused", status: "DECLINED", amount: "1000" },
      { ...paid, id: "guest", status: "PENDING", amount: "1000", userId: null },
    ],
  };
  assert.deepEqual(summarizeOwnedShare(share), {
    total: "9007199254750993", paid: "9007199254740993", pending: "5000",
  });
});
