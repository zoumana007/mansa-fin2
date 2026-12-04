import assert from "node:assert/strict";
import test from "node:test";
import { buildExpenseSharePlan, expenseShareSourceAmount } from "../src/api/expense-share-plan";

void test("guest shares are explicit, preserve exact amounts and reject contact details as the guest name", () => {
  assert.deepEqual(
    buildExpenseSharePlan("1200", "XOF", "CUSTOM", [
      { reference: "Ami invité", amount: "350", externalGuest: true },
      { reference: "awa", amount: "500" },
    ]),
    {
      participants: [
        { participantRef: "ami invité", amount: "350", externalGuest: true },
        { participantRef: "awa", amount: "500" },
      ],
      remainder: "350",
    },
  );
  assert.throws(
    () =>
      buildExpenseSharePlan("1200", "XOF", "CUSTOM", [
        { reference: "ami@example.test", amount: "350", externalGuest: true },
      ]),
    /surnom/u,
  );
});
import type { WalletHistoryEntry } from "../src/api/wallet";

const people = [
  { reference: "@Awa", amount: "150,00" },
  { reference: "moussa", amount: "50,00" },
];

void test("custom shares convert displayed currency exactly and preserve the organizer remainder", () => {
  assert.deepEqual(buildExpenseSharePlan("25000", "EUR", "CUSTOM", people), {
    participants: [
      { participantRef: "awa", amount: "15000" },
      { participantRef: "moussa", amount: "5000" },
    ],
    remainder: "5000",
  });
  assert.throws(() => buildExpenseSharePlan("20000", "XOF", "CUSTOM", people), /part valide/);
});

void test("sharing from Activity only accepts an exact posted debit", () => {
  const entry: WalletHistoryEntry = {
    id: "entry",
    direction: "DEBIT",
    amount: "9007199254740993",
    currencyCode: "XOF",
    label: "Dépense",
    reference: null,
    createdAt: "2027-01-01T10:00:00.000Z",
    transaction: {
      id: "tx",
      type: "PAYMENT",
      description: "Dépense",
      effectiveAt: "2027-01-01T10:00:00.000Z",
      postedAt: "2027-01-01T10:00:00.000Z",
      businessReference: null,
    },
  };
  assert.equal(expenseShareSourceAmount(entry), entry.amount);
  assert.throws(() => expenseShareSourceAmount({ ...entry, fractionalAtoms: 1 }), /sans arrondi/);
  assert.throws(() => expenseShareSourceAmount({ ...entry, direction: "CREDIT" }), /comptabilisée/);
});

void test("equal and percentage plans account for every minor unit", () => {
  assert.deepEqual(
    buildExpenseSharePlan("5", "XOF", "EQUAL", people).participants.map((item) => item.amount),
    ["3", "2"],
  );
  const plan = buildExpenseSharePlan("9007199254740993", "XOF", "PERCENTAGE", [
    { reference: "awa", amount: "33,33" },
    { reference: "moussa", amount: "66,67" },
  ]);
  assert.equal(
    plan.participants.reduce((sum, item) => sum + BigInt(item.amount), BigInt(plan.remainder)),
    9007199254740993n,
  );
  assert.equal(plan.remainder, "1");
  assert.throws(() => buildExpenseSharePlan("1", "XOF", "EQUAL", people), /unité minimale/);
  assert.throws(
    () =>
      buildExpenseSharePlan("100", "XOF", "PERCENTAGE", [{ reference: "awa", amount: "33.333" }]),
    /décimales/,
  );
  assert.throws(
    () => buildExpenseSharePlan("5", "XOF", "EQUAL", [...people, { reference: "AWA", amount: "" }]),
    /une seule/,
  );
});
