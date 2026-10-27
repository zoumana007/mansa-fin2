import assert from "node:assert/strict";
import test from "node:test";
import { filterBudgets } from "../src/utils/budget-list.js";
import type { ClientBudget } from "../src/api/budgets.js";
void test("budget archive filters preserve paused budgets and normalize searches without mutating records", () => {
  const rows = ["ACTIVE", "PAUSED", "ARCHIVED"].map((status, i) => ({
    id: String(i),
    title: "Épargne",
    status,
  })) as ClientBudget[];
  assert.deepEqual(
    filterBudgets(rows, "CURRENT", " e\u0301pargne ").map((row) => row.id),
    ["0", "1"],
  );
  assert.deepEqual(
    filterBudgets(rows, "ARCHIVED", "").map((row) => row.id),
    ["2"],
  );
  assert.equal(filterBudgets(rows, "ALL", "").length, 3);
  assert.equal(filterBudgets(rows, "PAUSED", "").length, 1);
  assert.equal(filterBudgets(rows, "ALL", "absent").length, 0);
  assert.equal(rows.length, 3);
});
