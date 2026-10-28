import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { BudgetService } from "../src/budget/budget.service.js";
import {
  renderBudgetCsv,
  budgetExportDecimal,
  type BudgetExportSnapshot,
} from "../src/budget/budget-csv.js";

const budgetId = "33333333-3333-4333-8333-333333333333";
const transactionId = "44444444-4444-4444-8444-444444444444";
const snapshot: BudgetExportSnapshot = {
  budgetId,
  title: "Transport",
  currencyCode: "XOF",
  scope: "PERIOD",
  periodStart: "2027-01-01T00:00:00.000Z",
  periodEnd: "2027-01-31T23:59:59.999Z",
  calculatedAt: "2027-02-01T00:00:00.000Z",
  limitAmount: "100",
  spentAtoms: "1005000",
  items: [
    {
      transactionId,
      effectiveAt: "2027-01-15T00:00:00.000Z",
      description: "Trajet",
      atoms: "1005000",
    },
  ],
};
function fixture() {
  const row = {
    id: budgetId,
    title: snapshot.title,
    scope: "PERIOD",
    scopeValue: null,
    currencyCode: "XOF",
    walletId: "wallet",
    status: "ARCHIVED",
    settingsRevision: 3,
    limitAmount: 100n,
    periodStart: new Date(snapshot.periodStart),
    periodEnd: new Date(snapshot.periodEnd),
  };
  const decision = {
    allowed: true,
    mode: "READ_ONLY",
    servicingEnabled: false,
    newOperationsEnabled: false,
  };
  let visible = true,
    failAudit = false,
    count = 1;
  const audits: {
    data: { newValue: { sha256: string; format?: string; templateVersion?: string } };
  }[] = [];
  const queries: { take: number }[] = [];
  const database = {
    $queryRaw: () => Promise.resolve([{ ready: true }]),
    clientBudget: {
      findFirst: ({ where }: { where: unknown }) => {
        assert.deepEqual(where, { id: budgetId, ownerUserId: "owner" });
        return Promise.resolve(visible ? row : null);
      },
      findMany: () => Promise.resolve([row]),
    },
    wallet: { findFirst: () => Promise.resolve({ id: "wallet", environment: "test" }) },
    ledgerTransaction: {
      findMany: (query: { take: number }) => {
        queries.push(query);
        return Promise.resolve(
          Array.from({ length: count }, () => ({
            id: transactionId,
            description: "Trajet",
            effectiveAt: new Date("2027-01-15"),
          })),
        );
      },
    },
    clientTransactionCategory: { findMany: () => Promise.resolve([]) },
    clientTransactionCategorySplit: { findMany: () => Promise.resolve([]) },
    ledgerEntry: {
      findMany: () =>
        Promise.resolve([
          {
            transactionId,
            amount: 100n,
            fractionalAtoms: 5000,
            currencyCode: "XOF",
            account: { wallet: { id: "wallet" } },
            transaction: { effectiveAt: new Date("2027-01-15") },
          },
        ]),
    },
    accessAudit: {
      create: (audit: (typeof audits)[number]) => {
        if (failAudit) throw new Error("audit failed");
        audits.push(audit);
        return Promise.resolve({});
      },
    },
  };
  const service = new BudgetService(
    {
      $transaction: (write: (db: unknown) => Promise<unknown>, options: unknown) => {
        assert.deepEqual(options, {
          isolationLevel: "RepeatableRead",
          maxWait: 5000,
          timeout: 15000,
        });
        return write(database);
      },
    } as never,
    { evaluateForClient: () => Promise.resolve(decision) } as never,
  );
  return {
    service,
    row,
    audits,
    queries,
    decision,
    hide: () => {
      visible = false;
    },
    fail: () => {
      failAudit = true;
    },
    overflow: () => {
      count = 2001;
    },
  };
}

void test("budget CSV is exact, deterministic, explicit about minor units and reconciles overspending", () => {
  assert.equal(budgetExportDecimal(-1n), "-0.0001");
  assert.equal(budgetExportDecimal(90071992547409930001n), "9007199254740993.0001");
  const text = renderBudgetCsv(snapshot).toString("utf8");
  assert.ok(text.startsWith("schema_version,"));
  assert.ok(text.includes("amount_minor_exact"));
  assert.ok(text.includes("NOT_BANK_STATEMENT"));
  assert.ok(text.includes('"REMAINING","","","Planning difference, not wallet balance",-0.5'));
  assert.ok(text.includes(",100.5\r\n"));
  assert.deepEqual(renderBudgetCsv(snapshot), renderBudgetCsv(snapshot));
  assert.ok(
    renderBudgetCsv({ ...snapshot, spentAtoms: "0", items: [] })
      .toString()
      .includes('"SPENT","",""'),
  );
});

void test("CSV text is formula-safe, quoted and never rounded to make an inconsistent report reconcile", () => {
  const first = snapshot.items[0];
  assert.ok(first);
  for (const dangerous of ["=1+1", "+SUM(A1)", "-cmd", "@command", "\t=1", 'Nom, "test"']) {
    const text = renderBudgetCsv({
      ...snapshot,
      title: dangerous,
      items: [{ ...first, description: dangerous }],
    }).toString();
    if (dangerous.startsWith("Nom")) assert.ok(text.includes('"Nom, ""test"""'));
    else assert.ok(text.includes(`"'${dangerous}"`));
  }
  for (const invalid of [
    { spentAtoms: "1" },
    { limitAmount: "100.5" },
    { limitAmount: "9223372036854775808" },
    { scope: "CARD" },
    { periodEnd: "bad" },
    { items: [...snapshot.items, ...snapshot.items] },
    { items: [{ ...first, atoms: "-1" }] },
    { items: Array(2001).fill(snapshot.items[0]) },
  ])
    assert.throws(() => renderBudgetCsv({ ...snapshot, ...invalid }));
});

void test("private CSV recalculates archived budgets in one snapshot and audits precisely the returned bytes", async () => {
  const f = fixture();
  const result = await f.service.csv("owner", budgetId);
  assert.equal(result.fileName, `mansa-budget-${budgetId}.csv`);
  assert.ok(result.bytes.toString().includes(",100.5\r\n"));
  assert.equal(f.queries[0]?.take, 2001);
  assert.equal(
    f.audits[0]?.data.newValue.sha256,
    createHash("sha256").update(result.bytes).digest("hex"),
  );
  assert.equal(JSON.stringify(f.audits).includes("Trajet"), false);
  f.fail();
  await assert.rejects(f.service.csv("owner", budgetId), /audit failed/);
});

void test("CSV never produces a partial file or exports an unavailable budget or source", async () => {
  const f = fixture();
  f.overflow();
  await assert.rejects(f.service.csv("owner", budgetId), /limit/);
  assert.equal(f.audits.length, 0);
  f.hide();
  await assert.rejects(f.service.csv("owner", budgetId), /not available/);
  const unsupported = fixture();
  unsupported.row.scope = "COUNTRY";
  await assert.rejects(unsupported.service.csv("owner", budgetId));
  const disabled = fixture();
  disabled.decision.allowed = false;
  await assert.rejects(disabled.service.csv("owner", budgetId));
});

void test("budget export has separate self permission and MFA without granting roles or rewriting schema", async () => {
  const controller = await readFile(
    new URL("../src/budget/budget.controller.ts", import.meta.url),
    "utf8",
  );
  assert.match(
    controller,
    /@Get\(":budgetId\/csv"\)[\s\S]*?@RequireMfa\(\)[\s\S]*?@RequireSelfPermissions\("budget.export.self"\)/,
  );
  const migration = await readFile(
    new URL(
      "../../../database/prisma/migrations/20270116000000_add_budget_export_permission/migration.sql",
      import.meta.url,
    ),
    "utf8",
  );
  assert.ok(migration.includes("budget.export.self"));
  assert.ok(!/INSERT INTO role_permissions|ALTER TABLE|DROP/i.test(migration));
  assert.match(
    controller,
    /@Get\(":budgetId\/pdf"\)[\s\S]*?@RequireMfa\(\)[\s\S]*?@RequireSelfPermissions\("budget.export.self"\)/,
  );
});

void test("PDF uses the same owned archived snapshot, permission gates and atomic audit as CSV", async () => {
  const f = fixture();
  const result = await f.service.pdf("owner", budgetId);
  assert.equal(result.fileName, `mansa-budget-${budgetId}.pdf`);
  assert.equal(result.bytes.subarray(0, 5).toString(), "%PDF-");
  assert.equal(f.audits[0]?.data.newValue.format, "PDF");
  assert.equal(f.audits[0].data.newValue.templateVersion, "budget-private-pdf-v1");
  assert.equal(
    f.audits[0].data.newValue.sha256,
    createHash("sha256").update(result.bytes).digest("hex"),
  );
  f.fail();
  await assert.rejects(f.service.pdf("owner", budgetId), /audit failed/);
  f.hide();
  await assert.rejects(f.service.pdf("owner", budgetId), /not available/);
  const overflow = fixture();
  overflow.overflow();
  await assert.rejects(overflow.service.pdf("owner", budgetId), /limit/);
  const unsupported = fixture();
  unsupported.row.title = "Budget 🧾";
  await assert.rejects(unsupported.service.pdf("owner", budgetId), /police/);
  assert.equal(unsupported.audits.length, 0);
  assert.ok((await unsupported.service.csv("owner", budgetId)).bytes.toString().includes("🧾"));
});
