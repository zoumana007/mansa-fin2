/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";
import { BudgetService } from "../src/budget/budget.service.js";

const enabled = { allowed: true, newOperationsEnabled: true };

test("budgets are owner-scoped and cannot bypass disabled creation", async () => {
  let query: unknown;
  const service = new BudgetService(
    { clientBudget: { findMany: (value: unknown) => { query = value; return Promise.resolve([]); }, create: () => Promise.resolve({}) } } as never,
    { evaluateForClient: () => Promise.resolve({ ...enabled, newOperationsEnabled: false }) } as never,
  );
  assert.deepEqual(await service.list("user-a"), []);
  assert.deepEqual(query, { where: { ownerUserId: "user-a" }, orderBy: { createdAt: "desc" } });
  await assert.rejects(service.create("user-a", { title: "Transport", scope: "CATEGORY", currencyCode: "XOF", limitAmount: "12000", periodStart: "2027-01-01T00:00:00.000Z", periodEnd: "2027-02-01T00:00:00.000Z" }), (error: unknown) => error instanceof ConflictException);
});

test("budgets reject non-positive limits and inverted periods", async () => {
  const service = new BudgetService({ clientBudget: { create: () => Promise.resolve({}) } } as never, { evaluateForClient: () => Promise.resolve(enabled) } as never);
  await assert.rejects(service.create("user-a", { title: "Transport", scope: "CATEGORY", currencyCode: "XOF", limitAmount: "0", periodStart: "2027-02-01T00:00:00.000Z", periodEnd: "2027-01-01T00:00:00.000Z" }), (error: unknown) => error instanceof ConflictException);
});

test("an archived budget is terminal and every transition remains owner-scoped", async () => {
  let query: unknown;
  const service = new BudgetService(
    { clientBudget: { findFirst: (value: unknown) => { query = value; return Promise.resolve({ id: "budget-a", status: "ARCHIVED" }); }, update: () => Promise.resolve({}) } } as never,
    { evaluateForClient: () => Promise.resolve(enabled) } as never,
  );
  await assert.rejects(service.updateStatus("user-a", "budget-a", "ACTIVE"), (error: unknown) => error instanceof ConflictException);
  assert.deepEqual(query, { where: { id: "budget-a", ownerUserId: "user-a" } });
});
