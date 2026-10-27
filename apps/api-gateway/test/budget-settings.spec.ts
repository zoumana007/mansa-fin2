import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { BudgetService } from "../src/budget/budget.service.js";

function fixture() {
  let row = {
    id: "budget",
    title: "Voyage",
    limitAmount: 100n,
    currencyCode: "XOF",
    status: "ACTIVE",
    settingsRevision: 0,
    alertRevision: 3,
    walletId: "wallet",
    scope: "CATEGORY",
    scopeValue: "transport" as string | null,
    periodStart: new Date("2027-01-01T00:00:00.000Z"),
    periodEnd: new Date("2027-01-31T23:59:59.999Z"),
  };
  const events: unknown[] = [];
  const decision = {
    allowed: true,
    mode: "ENABLED",
    servicingEnabled: true,
    newOperationsEnabled: false,
  };
  const database = {
    $queryRaw: (sql: TemplateStringsArray) =>
      Promise.resolve(sql.join("").includes("pg_trigger") ? [{ ready: true }] : [{ id: "budget" }]),
    clientBudget: {
      findFirst: (query: { where: unknown }) => {
        assert.deepEqual(query.where, { id: "budget", ownerUserId: "owner" });
        return Promise.resolve(row);
      },
      update: (query: {
        data: {
          title: string;
          limitAmount: bigint;
          settingsRevision: unknown;
          alertRevision: unknown;
          periodStart?: Date;
          periodEnd?: Date;
        };
      }) => {
        assert.deepEqual(query.data.settingsRevision, { increment: 1 });
        assert.deepEqual(query.data.alertRevision, { increment: 1 });
        row = {
          ...row,
          title: query.data.title,
          limitAmount: query.data.limitAmount,
          settingsRevision: row.settingsRevision + 1,
          alertRevision: row.alertRevision + 1,
          periodStart: query.data.periodStart ?? row.periodStart,
          periodEnd: query.data.periodEnd ?? row.periodEnd,
        };
        return Promise.resolve(row);
      },
    },
    accessAudit: {
      create: (value: unknown) => {
        events.push(value);
        return Promise.resolve({});
      },
    },
  };
  const service = new BudgetService(
    {
      ...database,
      $transaction: (write: (db: unknown) => Promise<unknown>) => write(database),
    } as never,
    { evaluateForClient: () => Promise.resolve(decision) } as never,
  );
  return {
    service,
    events,
    decision,
    row: () => row,
    archive: () => {
      row.status = "ARCHIVED";
    },
  };
}
void test("budget settings expose only owned editable metadata and preserve exact money", async () => {
  const f = fixture();
  assert.deepEqual(await f.service.settings("owner", "budget"), {
    budgetId: "budget",
    title: "Voyage",
    limitAmount: "100",
    currencyCode: "XOF",
    revision: 0,
    editable: true,
    walletId: "wallet",
    scope: "CATEGORY",
    scopeValue: "transport",
    periodStart: f.row().periodStart.toISOString(),
    periodEnd: f.row().periodEnd.toISOString(),
  });
  const changed = await f.service.updateSettings("owner", "budget", {
    expectedRevision: 0,
    title: "  Études  ",
    limitAmount: "9007199254740993",
  });
  assert.equal(changed.limitAmount, "9007199254740993");
  assert.equal(changed.title, "Études");
  assert.equal(changed.revision, 1);
  assert.equal(f.row().alertRevision, 4);
  assert.equal(f.events.length, 1);
  const audit = JSON.stringify(f.events);
  assert.match(audit, /budget.settings.changed/);
  assert.match(audit, /9007199254740993/);
  assert.ok(!audit.includes("Études"));
});
void test("identical settings replay without writes and stale edits cannot overwrite a newer revision", async () => {
  const f = fixture(),
    input = { expectedRevision: 0, title: "Projet", limitAmount: "200" };
  const first = await f.service.updateSettings("owner", "budget", input);
  assert.deepEqual(await f.service.updateSettings("owner", "budget", input), first);
  assert.equal(f.events.length, 1);
  await assert.rejects(
    f.service.updateSettings("owner", "budget", { ...input, limitAmount: "300" }),
    /concurrently/,
  );
  assert.equal(f.row().limitAmount, 200n);
  assert.equal(f.events.length, 1);
});
void test("invalid settings, read-only, disabled servicing and archives cannot mutate budgets", async () => {
  const invalid = new BudgetService({} as never, {} as never);
  const input = { expectedRevision: 0, title: "Projet", limitAmount: "200" };
  for (const change of [
    { title: " " },
    { title: "a".repeat(121) },
    { limitAmount: "0" },
    { limitAmount: "01" },
    { limitAmount: "1.5" },
    { limitAmount: "9223372036854775808" },
    { expectedRevision: -1 },
  ])
    await assert.rejects(
      invalid.updateSettings("owner", "budget", { ...input, ...change }),
      /Invalid/,
    );
  const f = fixture();
  f.decision.mode = "READ_ONLY";
  assert.equal((await f.service.settings("owner", "budget")).editable, false);
  await assert.rejects(f.service.updateSettings("owner", "budget", input), /capability/);
  f.decision.mode = "SERVICING_ONLY";
  f.decision.servicingEnabled = false;
  await assert.rejects(f.service.updateSettings("owner", "budget", input), /capability/);
  f.decision.servicingEnabled = true;
  await f.service.updateSettings("owner", "budget", input);
  f.archive();
  await assert.rejects(f.service.updateSettings("owner", "budget", input), /cannot change/);
  assert.equal(f.events.length, 1);
});

void test("creation recovery confirms its original intent after edits without exposing current private revisions", async () => {
  const input = {
    title: "Original",
    scope: "PERIOD" as const,
    walletId: "wallet",
    currencyCode: "XOF",
    limitAmount: "100",
    periodStart: "2027-01-01T00:00:00.000Z",
    periodEnd: "2027-02-01T00:00:00.000Z",
    idempotencyKey: "original-budget-key",
  };
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify([
        input.walletId,
        input.title,
        input.scope,
        null,
        input.currencyCode,
        input.limitAmount,
        input.periodStart,
        input.periodEnd,
      ]),
    )
    .digest("hex");
  const service = new BudgetService(
    {
      clientBudget: {
        findUnique: () =>
          Promise.resolve({
            id: "budget",
            title: "Renommé",
            limitAmount: 900n,
            status: "ARCHIVED",
            settingsRevision: 2,
            requestHash,
            periodStart: new Date("2028-01-01T00:00:00.000Z"),
            periodEnd: new Date("2028-02-01T00:00:00.000Z"),
          }),
      },
    } as never,
    {} as never,
  );
  assert.deepEqual(await service.create("owner", input), {
    id: "budget",
    title: "Original",
    limitAmount: 100n,
    status: "ARCHIVED",
    periodStart: new Date(input.periodStart),
    periodEnd: new Date(input.periodEnd),
    scope: "PERIOD",
    scopeValue: null,
  });
  await assert.rejects(
    service.create("owner", { ...input, limitAmount: "900" }),
    /another budget request/,
  );
});

void test("period changes are revision protected, idempotent and auditable without rewriting other settings", async () => {
  const f = fixture();
  const input = {
    expectedRevision: 0,
    title: "Voyage",
    limitAmount: "100",
    periodStart: "2027-02-01T00:00:00.000Z",
    periodEnd: "2027-02-28T23:59:59.999Z",
  };
  const next = await f.service.updateSettings("owner", "budget", input);
  assert.equal(next.periodStart, input.periodStart);
  assert.equal(next.periodEnd, input.periodEnd);
  assert.equal(next.revision, 1);
  assert.equal(f.row().alertRevision, 4);
  assert.deepEqual(await f.service.updateSettings("owner", "budget", input), next);
  assert.equal(f.events.length, 1);
  const audit = JSON.stringify(f.events);
  assert.ok(audit.includes("2027-01-01T00:00:00.000Z"));
  assert.ok(audit.includes(input.periodEnd));
  await assert.rejects(
    f.service.updateSettings("owner", "budget", {
      ...input,
      periodEnd: "2027-03-01T00:00:00.000Z",
    }),
    /concurrently/,
  );
  const legacy = await f.service.updateSettings("owner", "budget", {
    expectedRevision: 1,
    title: "Autre nom",
    limitAmount: "100",
  });
  assert.equal(legacy.periodStart, input.periodStart);
  assert.equal(legacy.periodEnd, input.periodEnd);
  f.decision.mode = "READ_ONLY";
  await assert.rejects(
    f.service.updateSettings("owner", "budget", {
      ...input,
      expectedRevision: 2,
      periodEnd: "2027-03-31T23:59:59.999Z",
    }),
    /capability/,
  );
  f.archive();
  await assert.rejects(
    f.service.updateSettings("owner", "budget", { ...input, expectedRevision: 2 }),
    /cannot change/,
  );
});

void test("incomplete, non-canonical or inverted periods fail before database or capability access", async () => {
  const service = new BudgetService({} as never, {} as never);
  for (const period of [
    { periodStart: "2027-01-01T00:00:00.000Z" },
    { periodEnd: "2027-02-01T00:00:00.000Z" },
    { periodStart: "bad", periodEnd: "bad" },
    { periodStart: "2027-01-01T00:00:00.000Z", periodEnd: "2027-01-01T00:00:00.000Z" },
    { periodStart: "2027-01-02T00:00:00.000Z", periodEnd: "2027-01-01T00:00:00.000Z" },
    { periodStart: "2027-02-30T00:00:00.000Z", periodEnd: "2027-03-05T00:00:00.000Z" },
  ])
    await assert.rejects(
      service.updateSettings("owner", "budget", {
        expectedRevision: 0,
        title: "Voyage",
        limitAmount: "100",
        ...period,
      }),
      /Invalid budget period/,
    );
});
