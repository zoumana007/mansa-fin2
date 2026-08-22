import assert from "node:assert/strict";
import test from "node:test";
import {
  buildExpenseSplit,
  canCreateExternalSplitLink,
  createDefaultTransactionPreferences,
  normalizeTags,
  validateCategorySplit,
} from "../src/utils/transaction-money-management";

void test("category split must exactly match the transaction amount", () => {
  assert.equal(
    validateCategorySplit(10_000, [
      { category: "FOOD", amount: 6_000 },
      { category: "TRANSPORT", amount: 4_000 },
    ]),
    true,
  );
  assert.equal(validateCategorySplit(10_000, [{ category: "FOOD", amount: 9_999 }]), false);
});

void test("equal expense split preserves every minor currency unit", () => {
  const split = buildExpenseSplit(10_001, "EQUAL", [
    { id: "a", displayName: "A", isMansaUser: true },
    { id: "b", displayName: "B", isMansaUser: true },
    { id: "c", displayName: "C", isMansaUser: false },
  ]);

  assert.deepEqual(split.map((participant) => participant.amount), [3334, 3334, 3333]);
  assert.equal(split.reduce((sum, participant) => sum + (participant.amount ?? 0), 0), 10_001);
});

void test("custom split rejects totals that do not match", () => {
  assert.throws(
    () =>
      buildExpenseSplit(5_000, "CUSTOM", [
        { id: "a", displayName: "A", isMansaUser: true, amount: 2_000 },
        { id: "b", displayName: "B", isMansaUser: true, amount: 2_000 },
      ]),
    /CUSTOM_SPLIT_TOTAL_MISMATCH/,
  );
});

void test("percentage split remains deterministic for rounding", () => {
  const split = buildExpenseSplit(101, "PERCENTAGE", [
    { id: "a", displayName: "A", isMansaUser: true, percentage: 50 },
    { id: "b", displayName: "B", isMansaUser: false, percentage: 50 },
  ]);
  assert.deepEqual(split.map((participant) => participant.amount), [50, 51]);
});

void test("external payment link is only relevant when a non-MANSA recipient exists", () => {
  assert.equal(
    canCreateExternalSplitLink([
      { id: "a", displayName: "A", isMansaUser: true },
      { id: "b", displayName: "B", isMansaUser: false },
    ]),
    true,
  );
  assert.equal(canCreateExternalSplitLink([{ id: "a", displayName: "A", isMansaUser: true }]), false);
});

void test("personal tags are normalized, deduplicated and bounded", () => {
  assert.deepEqual(normalizeTags([" Voyage ", "voyage", "FAMILLE", ""]), ["voyage", "famille"]);
});

void test("sensitive transaction preferences default to analytics visible until user opts out", () => {
  assert.deepEqual(createDefaultTransactionPreferences("GOVERNMENT"), {
    category: "GOVERNMENT",
    note: "",
    tags: [],
    favorite: false,
    includeInAnalytics: true,
    hiddenFromHome: false,
  });
});
