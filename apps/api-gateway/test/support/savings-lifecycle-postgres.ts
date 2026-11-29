import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import type { Prisma } from "../../src/generated/prisma/client.js";
import { LedgerService } from "../../src/ledger/ledger.service.js";
import { SavingsService } from "../../src/savings/savings.service.js";
import { BudgetService } from "../../src/budget/budget.service.js";
import { NotificationService } from "../../src/notification/notification.service.js";
import { SavingsReconciliationService } from "../../src/savings/savings-reconciliation.service.js";
import { savingsMovementPosting } from "../../src/savings/savings-movement.js";
import { SavingsReconciliationReviewService } from "../../src/savings/savings-reconciliation-review.service.js";
import { SavingsReconciliationRepairService } from "../../src/savings/savings-reconciliation-repair.service.js";
import { withUtcPostgresSessionUrl } from "../../src/database/postgres-session.js";

const url = process.env.SAVINGS_LIFECYCLE_TEST_URL;
if (!url) throw Error("Isolated PostgreSQL URL required");
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: withUtcPostgresSessionUrl(url) }),
});
const allowed = {
  evaluate: () =>
    Promise.resolve({
      allowed: true,
      mode: "ENABLED",
      servicingEnabled: true,
      newOperationsEnabled: true,
    }),
};
const ledger = new LedgerService(prisma as never);
const service = new SavingsService(prisma as never, allowed as never, ledger);
const context = { currencyCode: "XOF", countryCode: "ML", environment: "SANDBOX" };

async function fixture() {
  const owner = await prisma.user.create({
    data: { email: `${randomUUID()}@savings.test`, status: "ACTIVE", countryCode: "ML" },
  });
  const account = await prisma.ledgerAccount.create({
    data: {
      ...context,
      publicReference: randomUUID(),
      ownerType: "USER",
      ownerId: owner.id,
      type: "LIABILITY",
      subtype: "WALLET_MAIN",
      normalBalance: "CREDIT",
    },
  });
  const treasury = await prisma.ledgerAccount.create({
    data: {
      ...context,
      publicReference: randomUUID(),
      ownerType: "TECHNICAL",
      type: "ASSET",
      normalBalance: "DEBIT",
    },
  });
  const source = await prisma.wallet.create({
    data: {
      ...context,
      publicReference: randomUUID(),
      ownerType: "USER",
      ownerId: owner.id,
      ownerUserId: owner.id,
      type: "MAIN",
      status: "ACTIVE",
      ledgerAccountId: account.id,
    },
  });
  await ledger.postTransaction(
    {
      ...context,
      journalCode: "GENERAL",
      type: "TEST_INITIAL_BALANCE",
      idempotencyKey: randomUUID(),
      description: "Isolated test fixture",
      source: "test",
      effectiveAt: new Date().toISOString(),
      entries: [
        { accountId: treasury.id, direction: "DEBIT", amount: "10000", label: "test" },
        { accountId: account.id, direction: "CREDIT", amount: "10000", label: "test" },
      ],
    },
    owner.id,
  );
  const vault = await service.create(owner.id, {
    sourceWalletId: source.id,
    title: "Test",
    category: "urgence",
    idempotencyKey: randomUUID(),
  });
  const savingsWallet = await prisma.wallet.findUniqueOrThrow({ where: { id: vault.wallet.id } });
  return { owner, source, vault, savingsWallet, treasury };
}

try {
  const exportPermission = await prisma.permission.findUniqueOrThrow({
    where: { code: "budget.export.self" },
  });
  assert.equal(exportPermission.critical, true);
  assert.equal(
    await prisma.rolePermission.count({ where: { permissionId: exportPermission.id } }),
    0,
  );
  await prisma.ledgerJournal.upsert({
    where: { code: "GENERAL" },
    update: { fractionalPostingEnabled: true },
    create: { code: "GENERAL", name: "Test", fractionalPostingEnabled: true },
  });
  const f = await fixture();
  {
    // Isolated fixture only: insert six-digit timestamps while PREPARED, then
    // let the real Ledger service post/seal/audit them. Never alter posted rows.
    const owner = await fixture();
    const budgets = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const input = {
      title: "Janvier",
      scope: "PERIOD" as const,
      walletId: owner.source.id,
      currencyCode: "XOF",
      limitAmount: "100",
      periodStart: "2027-01-01T00:00:00.000Z",
      periodEnd: "2027-01-31T23:59:59.999Z",
      idempotencyKey: randomUUID(),
    };
    const january = await budgets.create(owner.owner.id, input);
    const february = await budgets.create(owner.owner.id, {
      ...input,
      title: "Février",
      periodStart: "2027-02-01T00:00:00.000Z",
      periodEnd: "2027-02-28T23:59:59.999Z",
      idempotencyKey: randomUUID(),
    });
    const postAt = async (at: string, amount: string) => {
      const preciseLedger = new LedgerService({
        ledgerTransaction: prisma.ledgerTransaction,
        $transaction: (
          write: (db: unknown) => Promise<unknown>,
          options: { isolationLevel: "Serializable" },
        ) =>
          prisma.$transaction(
            async (db) =>
              write({
                ...db,
                ledgerTransaction: {
                  ...db.ledgerTransaction,
                  create: async (args: Prisma.LedgerTransactionCreateArgs) => {
                    const row = await db.ledgerTransaction.create(args);
                    await db.$executeRaw`UPDATE ledger_transactions SET effective_at = ${at}::timestamptz WHERE id = ${row.id}::uuid AND status = 'PREPARED'`;
                    return row;
                  },
                },
              }),
            options,
          ),
      } as never);
      return preciseLedger.postTransaction(
        {
          ...context,
          journalCode: "GENERAL",
          type: "TEST_BUDGET_BOUNDARY",
          idempotencyKey: randomUUID(),
          description: "Isolated microsecond boundary",
          source: "test",
          effectiveAt: at,
          entries: [
            { accountId: owner.source.ledgerAccountId, direction: "DEBIT", amount, label: "test" },
            { accountId: owner.treasury.id, direction: "CREDIT", amount, label: "test" },
          ],
        },
        owner.owner.id,
      );
    };
    await postAt("2027-01-01T00:00:00.000001Z", "10");
    const tail = await postAt("2027-01-31T23:59:59.999999Z", "20");
    const outside = await postAt("2027-02-01T00:00:00.000000Z", "30");
    const before = await prisma.ledgerTransaction.count();
    const usage = await budgets.usage(owner.owner.id);
    assert.equal(usage.find((row) => row.budgetId === january.id)?.spentAmount, "30");
    assert.equal(usage.find((row) => row.budgetId === february.id)?.spentAmount, "30");
    const project = await prisma.clientProject.create({
      data: {
        ownerUserId: owner.owner.id,
        title: "Limite précise",
        category: "projet",
        targetAmount: 100n,
        currencyCode: "XOF",
        countryCode: "ML",
      },
    });
    const projectBudget = await budgets.create(owner.owner.id, {
      ...input,
      scope: "PROJECT",
      scopeValue: project.id,
      idempotencyKey: randomUUID(),
    });
    await budgets.setProjectTransaction(owner.owner.id, projectBudget.id, tail.id, true);
    const candidates = await budgets.projectTransactions(owner.owner.id, projectBudget.id);
    assert.ok(candidates.items.some((row) => row.transactionId === tail.id));
    assert.equal(
      (await budgets.usage(owner.owner.id)).find((row) => row.budgetId === projectBudget.id)
        ?.spentAmount,
      "20",
    );
    assert.equal(await prisma.ledgerTransaction.count(), before);
    // More than two pages. All entries share one JS millisecond, but four
    // different PostgreSQL microsecond timestamps; equal timestamps also
    // exercise the unique ID tie-breaker independently of insertion order.
    for (let index = 0; index < 103; index++) {
      const micros = String(123000 + (index % 4) * 200).padStart(6, "0");
      await postAt(`2027-01-15T12:00:00.${micros}Z`, "1");
    }
    const postingCount = await prisma.ledgerTransaction.count();
    const auditCount = await prisma.ledgerAudit.count();
    await assert.rejects(
      budgets.projectTransactions(owner.owner.id, projectBudget.id, outside.id),
      /cursor is not available/,
    );
    const expected = await prisma.$queryRaw<{ id: string }[]>`
      SELECT t.id FROM ledger_transactions t
      WHERE t.status = 'POSTED' AND t.currency_code = 'XOF'
        AND t.effective_at >= '2027-01-01T00:00:00Z'::timestamptz
        AND t.effective_at < '2027-02-01T00:00:00Z'::timestamptz
        AND EXISTS (SELECT 1 FROM ledger_entries e WHERE e.transaction_id = t.id
          AND e.account_id = ${owner.source.ledgerAccountId}::uuid AND e.status = 'POSTED'
          AND e.direction = 'DEBIT')
      ORDER BY t.effective_at DESC, t.id DESC
    `;
    const seen: string[] = [];
    let cursor: string | undefined;
    const sizes: number[] = [];
    for (let pageNumber = 0; pageNumber < 4; pageNumber++) {
      const page = await budgets.projectTransactions(owner.owner.id, projectBudget.id, cursor);
      sizes.push(page.items.length);
      seen.push(...page.items.map((item) => item.transactionId));
      if (page.nextCursor === null) break;
      assert.notEqual(page.nextCursor, cursor);
      cursor = page.nextCursor;
      assert.ok(sizes.length < 4);
    }
    assert.deepEqual(sizes, [50, 50, 5]);
    assert.deepEqual(
      seen,
      expected.map((item) => item.id),
    );
    assert.equal(new Set(seen).size, seen.length);
    assert.equal(
      (await budgets.usage(owner.owner.id)).find((item) => item.budgetId === projectBudget.id)
        ?.spentAmount,
      "20",
    );
    assert.equal(await prisma.ledgerTransaction.count(), postingCount);
    assert.equal(await prisma.ledgerAudit.count(), auditCount);
    const original = await prisma.clientBudget.findUniqueOrThrow({
      where: { id: projectBudget.id },
    });
    const edit = {
      expectedRevision: 0,
      title: original.title,
      limitAmount: original.limitAmount.toString(),
      periodStart: "2027-02-01T00:00:00.000Z",
      periodEnd: "2027-02-28T23:59:59.999Z",
    };
    const edits = await Promise.allSettled([
      budgets.updateSettings(owner.owner.id, projectBudget.id, edit),
      budgets.updateSettings(owner.owner.id, projectBudget.id, {
        ...edit,
        periodStart: "2027-03-01T00:00:00.000Z",
        periodEnd: "2027-03-31T23:59:59.999Z",
      }),
    ]);
    assert.equal(edits.filter((row) => row.status === "fulfilled").length, 1);
    assert.equal(edits.filter((row) => row.status === "rejected").length, 1);
    const winner = await budgets.settings(owner.owner.id, projectBudget.id);
    assert.equal(winner.revision, 1);
    await budgets.updateSettings(owner.owner.id, projectBudget.id, {
      ...edit,
      periodStart: winner.periodStart,
      periodEnd: winner.periodEnd,
    });
    assert.equal(
      await prisma.accessAudit.count({
        where: { targetId: projectBudget.id, action: "budget.settings.changed" },
      }),
      1,
    );
    await assert.rejects(
      budgets.updateSettings(f.owner.id, projectBudget.id, { ...edit, expectedRevision: 1 }),
      /not available/,
    );
    assert.equal(
      (await budgets.usage(owner.owner.id)).find((row) => row.budgetId === projectBudget.id)
        ?.spentAmount,
      "0",
    );
    assert.equal(
      await prisma.clientBudgetTransactionLink.count({ where: { budgetId: projectBudget.id } }),
      1,
    );
    assert.ok(original.idempotencyKey);
    const receipt = await budgets.create(owner.owner.id, {
      ...input,
      scope: "PROJECT",
      scopeValue: project.id,
      idempotencyKey: original.idempotencyKey,
    });
    assert.equal(receipt.id, projectBudget.id);
    assert.equal(receipt.periodStart.toISOString(), input.periodStart);
    assert.equal(receipt.periodEnd.toISOString(), input.periodEnd);
    assert.equal(
      (await budgets.settings(owner.owner.id, projectBudget.id)).periodEnd,
      winner.periodEnd,
    );
    await budgets.updateSettings(owner.owner.id, projectBudget.id, {
      expectedRevision: 1,
      title: winner.title,
      limitAmount: winner.limitAmount,
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
    });
    assert.equal(
      (await budgets.usage(owner.owner.id)).find((row) => row.budgetId === projectBudget.id)
        ?.spentAmount,
      "20",
    );
    const restored = await prisma.clientBudget.findUniqueOrThrow({
      where: { id: projectBudget.id },
    });
    assert.equal(restored.requestHash, original.requestHash);
    assert.equal(restored.walletId, original.walletId);
    assert.equal(restored.scopeValue, original.scopeValue);
    assert.equal(restored.currencyCode, original.currencyCode);
    assert.equal(restored.alertRevision, original.alertRevision + 2);
    // Drilldown scans native timestamp/ID pages and shares the usage calculator.
    const counted: string[] = [];
    let expenseCursor: string | undefined;
    let total = 0n;
    for (let index = 0; index < 4; index++) {
      const page = await budgets.expenseTransactions(
        owner.owner.id,
        january.id,
        expenseCursor,
        "0",
      );
      counted.push(...page.items.map((item) => item.transactionId));
      total += page.items.reduce((sum, item) => sum + BigInt(item.amount), 0n);
      if (page.nextCursor === null) break;
      expenseCursor = page.nextCursor;
    }
    assert.deepEqual(
      counted,
      expected.map((item) => item.id),
    );
    assert.equal(total, 133n);
    const projectExpenses = await budgets.expenseTransactions(owner.owner.id, projectBudget.id);
    assert.deepEqual(
      projectExpenses.items.map((item) => item.transactionId),
      [tail.id],
    );
    assert.equal(projectExpenses.items[0]?.amount, "20");
    assert.ok(projectExpenses.nextCursor);
    const beforeScope = await budgets.settings(owner.owner.id, projectBudget.id);
    const scopeEdit = {
      expectedRevision: beforeScope.revision,
      title: beforeScope.title,
      limitAmount: beforeScope.limitAmount,
      scope: "PERIOD" as const,
      scopeValue: null,
    };
    const failing = new BudgetService(
      {
        $transaction: (write: (database: Prisma.TransactionClient) => Promise<unknown>) =>
          prisma.$transaction((database) =>
            write({
              ...database,
              accessAudit: {
                ...database.accessAudit,
                create: () => {
                  throw new Error("scope audit unavailable");
                },
              },
            }),
          ),
      } as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    await assert.rejects(
      failing.updateSettings(owner.owner.id, projectBudget.id, scopeEdit),
      /scope audit unavailable/,
    );
    assert.deepEqual(await budgets.settings(owner.owner.id, projectBudget.id), beforeScope);
    assert.equal(
      await prisma.clientBudgetTransactionLink.count({ where: { budgetId: projectBudget.id } }),
      1,
    );
    await budgets.updateSettings(owner.owner.id, projectBudget.id, scopeEdit);
    assert.equal(
      await prisma.clientBudgetTransactionLink.count({ where: { budgetId: projectBudget.id } }),
      0,
    );
    await assert.rejects(
      budgets.expenseTransactions(
        owner.owner.id,
        projectBudget.id,
        undefined,
        String(beforeScope.revision),
      ),
      /changed/,
    );
    const replayReceipt = await budgets.create(owner.owner.id, {
      ...input,
      scope: "PROJECT",
      scopeValue: project.id,
      idempotencyKey: original.idempotencyKey,
    });
    assert.equal(replayReceipt.scope, "PROJECT");
    assert.equal(replayReceipt.scopeValue, project.id);
    assert.equal((await budgets.settings(owner.owner.id, projectBudget.id)).scope, "PERIOD");
    await budgets.updateStatus(owner.owner.id, january.id, "ARCHIVED");
    assert.equal((await budgets.expenseTransactions(owner.owner.id, january.id)).items.length, 50);
    // Lifecycle history comes from immutable audits, not reconstructed current settings.
    const currentSettings = await budgets.settings(owner.owner.id, projectBudget.id);
    for (let index = 0; index < 52; index++) {
      await budgets.updateSettings(owner.owner.id, projectBudget.id, {
        expectedRevision: currentSettings.revision + index,
        title: currentSettings.title,
        limitAmount: String(200 + index),
      });
    }
    const unknownEvent = await prisma.accessAudit.create({
      data: {
        actorUserId: owner.owner.id,
        targetType: "client_budget",
        targetId: projectBudget.id,
        action: "budget.internal.unknown",
        reason: "private test fixture",
        newValue: { secret: "must not be exposed" },
      },
    });
    const expectedHistory = await prisma.accessAudit.findMany({
      where: {
        targetType: "client_budget",
        targetId: projectBudget.id,
        action: { not: "budget.internal.unknown" },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { id: true },
    });
    const auditTotal = await prisma.accessAudit.count();
    const historyIds: string[] = [];
    let historyCursor: string | undefined;
    for (let index = 0; index < 3; index++) {
      const page = await budgets.history(owner.owner.id, projectBudget.id, historyCursor);
      assert.ok(!JSON.stringify(page).includes("must not be exposed"));
      assert.ok(!JSON.stringify(page).includes("scopeValueHash"));
      historyIds.push(...page.items.map((item) => item.id));
      if (page.nextCursor === null) break;
      historyCursor = page.nextCursor;
    }
    assert.deepEqual(
      historyIds,
      expectedHistory.map((item) => item.id),
    );
    assert.equal(new Set(historyIds).size, historyIds.length);
    assert.ok(historyIds.length > 50);
    const januaryHistory = await budgets.history(owner.owner.id, january.id);
    assert.ok(januaryHistory.items.some((item) => item.current.status === "ARCHIVED"));
    const foreignCursor = januaryHistory.items[0]?.id;
    assert.ok(foreignCursor);
    await assert.rejects(
      budgets.history(owner.owner.id, projectBudget.id, foreignCursor),
      /cursor/,
    );
    await assert.rejects(
      budgets.history(owner.owner.id, projectBudget.id, unknownEvent.id),
      /cursor/,
    );
    await assert.rejects(budgets.history(f.owner.id, projectBudget.id), /not available/);
    const readonlyBudgets = new BudgetService(
      prisma as never,
      {
        evaluateForClient: async () => ({ ...(await allowed.evaluate()), mode: "READ_ONLY" }),
      } as never,
    );
    assert.deepEqual(
      (await readonlyBudgets.history(owner.owner.id, january.id)).items,
      januaryHistory.items,
    );
    assert.equal(await prisma.accessAudit.count(), auditTotal);
    const exported = await readonlyBudgets.csv(owner.owner.id, january.id);
    assert.ok(
      exported.bytes
        .toString()
        .includes(
          '"SPENT","","","Counted posted debits, not necessarily the full transaction amount",133\r\n',
        ),
    );
    assert.equal(exported.bytes.toString().split('"TRANSACTION"').length - 1, 105);
    const exportAudit = await prisma.accessAudit.findFirstOrThrow({
      where: { targetId: january.id, action: "budget.exported" },
      orderBy: { createdAt: "desc" },
    });
    assert.equal(
      (exportAudit.newValue as { sha256: string }).sha256,
      createHash("sha256").update(exported.bytes).digest("hex"),
    );
    await assert.rejects(prisma.accessAudit.delete({ where: { id: exportAudit.id } }), /immutable/);
    await assert.rejects(failing.csv(owner.owner.id, january.id), /scope audit unavailable/);
    assert.equal(
      await prisma.accessAudit.count({
        where: { targetId: january.id, action: "budget.exported" },
      }),
      1,
    );
    await assert.rejects(budgets.csv(f.owner.id, january.id), /not available/);
    const pdfExport = await readonlyBudgets.pdf(owner.owner.id, january.id);
    assert.equal(pdfExport.bytes.subarray(0, 5).toString(), "%PDF-");
    const pdfAudit = await prisma.accessAudit.findFirstOrThrow({
      where: {
        targetId: january.id,
        action: "budget.exported",
        newValue: { path: ["format"], equals: "PDF" },
      },
    });
    assert.equal(
      (pdfAudit.newValue as { sha256: string }).sha256,
      createHash("sha256").update(pdfExport.bytes).digest("hex"),
    );
    await assert.rejects(failing.pdf(owner.owner.id, january.id), /scope audit unavailable/);
    await assert.rejects(budgets.pdf(f.owner.id, january.id), /not available/);
    assert.equal(
      await prisma.accessAudit.count({
        where: { targetId: january.id, action: "budget.exported" },
      }),
      2,
    );
    assert.deepEqual(
      (await budgets.history(owner.owner.id, january.id)).items,
      januaryHistory.items,
    );
    await assert.rejects(budgets.expenseTransactions(f.owner.id, january.id), /not available/);
    assert.equal(await prisma.ledgerTransaction.count(), postingCount);
    assert.equal(await prisma.ledgerAudit.count(), auditCount);
  }
  {
    const owner = await fixture();
    const stranger = await fixture();
    const budgets = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const project = await prisma.clientProject.create({
      data: {
        ownerUserId: owner.owner.id,
        title: "Projet Ledger",
        category: "test",
        targetAmount: 10000n,
        currentAmount: 9000n,
        currencyCode: "XOF",
        countryCode: "ML",
      },
    });
    assert.deepEqual((await budgets.projects(owner.owner.id, owner.source.id)).items, [
      { id: project.id, name: project.title },
    ]);
    const input = {
      title: "Budget projet",
      scope: "PROJECT" as const,
      scopeValue: project.id,
      walletId: owner.source.id,
      currencyCode: "XOF",
      limitAmount: "100",
      periodStart: new Date(Date.now() - 86400000).toISOString(),
      periodEnd: new Date(Date.now() + 86400000).toISOString(),
      idempotencyKey: randomUUID(),
    };
    await assert.rejects(
      budgets.create(stranger.owner.id, { ...input, walletId: stranger.source.id }),
      /project is not available/,
    );
    const budget = await budgets.create(owner.owner.id, input);
    assert.equal(
      (await budgets.usage(owner.owner.id)).find((item) => item.budgetId === budget.id)
        ?.spentAmount,
      "0",
    );
    assert.deepEqual(await budgets.alertPreferences(owner.owner.id, budget.id), {
      budgetId: budget.id,
      thresholds: [50, 75, 90, 100],
      exceeded: true,
      revision: 0,
      editable: true,
    });
    await assert.rejects(budgets.alertPreferences(stranger.owner.id, budget.id), /not available/);
    await assert.rejects(
      budgets.updateAlertPreferences(stranger.owner.id, budget.id, {
        expectedRevision: 0,
        thresholds: [],
        exceeded: false,
      }),
      /not available/,
    );
    const alertRace = await Promise.allSettled([
      budgets.updateAlertPreferences(owner.owner.id, budget.id, {
        expectedRevision: 0,
        thresholds: [33],
        exceeded: false,
      }),
      budgets.updateAlertPreferences(owner.owner.id, budget.id, {
        expectedRevision: 0,
        thresholds: [75],
        exceeded: false,
      }),
    ]);
    assert.equal(alertRace.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(alertRace.filter((result) => result.status === "rejected").length, 1);
    const alertWinner = await budgets.alertPreferences(owner.owner.id, budget.id);
    assert.equal(alertWinner.revision, 1);
    assert.equal(
      await prisma.accessAudit.count({
        where: {
          targetType: "client_budget",
          targetId: budget.id,
          action: "budget.alerts.changed",
        },
      }),
      1,
    );
    await budgets.updateAlertPreferences(owner.owner.id, budget.id, {
      expectedRevision: 0,
      thresholds: alertWinner.thresholds,
      exceeded: false,
    });
    assert.equal(
      await prisma.accessAudit.count({
        where: {
          targetType: "client_budget",
          targetId: budget.id,
          action: "budget.alerts.changed",
        },
      }),
      1,
    );
    const alertAuditFailure = new BudgetService(
      {
        $transaction: (
          write: (db: Prisma.TransactionClient) => Promise<unknown>,
          options: { maxWait: number; timeout: number },
        ) =>
          prisma.$transaction(
            (database) =>
              write({
                $queryRaw: database.$queryRaw.bind(database),
                clientBudget: database.clientBudget,
                accessAudit: {
                  create: () => {
                    throw Error("isolated alert audit failure");
                  },
                },
              } as never),
            options,
          ),
      } as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    await assert.rejects(
      alertAuditFailure.updateAlertPreferences(owner.owner.id, budget.id, {
        expectedRevision: 1,
        thresholds: [],
        exceeded: false,
      }),
      /alert audit failure/,
    );
    assert.deepEqual(await budgets.alertPreferences(owner.owner.id, budget.id), alertWinner);
    await assert.rejects(
      prisma.$executeRaw`UPDATE client_budgets SET alert_thresholds = ARRAY[0,101] WHERE id = ${budget.id}::uuid`,
      /constraint/,
    );
    assert.deepEqual(await budgets.alertPreferences(owner.owner.id, budget.id), alertWinner);
    const post = (who: typeof owner) =>
      ledger.postTransaction(
        {
          ...context,
          journalCode: "GENERAL",
          type: "TEST_PROJECT_EXPENSE",
          precisionVersion: 2,
          idempotencyKey: randomUUID(),
          source: "test",
          description: "Dépense réelle du projet",
          effectiveAt: new Date().toISOString(),
          entries: [
            {
              accountId: who.source.ledgerAccountId,
              direction: "DEBIT",
              amount: "10",
              fractionalAtoms: 5000,
              label: "test",
            },
            {
              accountId: who.treasury.id,
              direction: "CREDIT",
              amount: "10",
              fractionalAtoms: 5000,
              label: "test",
            },
          ],
        },
        who.owner.id,
      );
    const posting = await post(owner);
    const foreign = await post(stranger);
    await assert.rejects(
      budgets.setProjectTransaction(owner.owner.id, budget.id, foreign.id, true),
      /transaction is not available/,
    );
    await assert.rejects(
      budgets.projectTransactions(stranger.owner.id, budget.id),
      /not available/,
    );
    await assert.rejects(
      budgets.projectTransactions(owner.owner.id, budget.id, foreign.id),
      /cursor is not available/,
    );
    const beforeLedger = await prisma.ledgerTransaction.count();
    await Promise.all([
      budgets.setProjectTransaction(owner.owner.id, budget.id, posting.id, true),
      budgets.setProjectTransaction(owner.owner.id, budget.id, posting.id, true),
    ]);
    assert.equal(
      await prisma.clientBudgetTransactionLink.count({ where: { budgetId: budget.id } }),
      1,
    );
    assert.equal(
      await prisma.accessAudit.count({
        where: {
          targetType: "client_budget",
          targetId: budget.id,
          action: "budget.transaction.linked",
        },
      }),
      1,
    );
    const usage = (await budgets.usage(owner.owner.id)).find((item) => item.budgetId === budget.id);
    assert.ok(usage);
    assert.deepEqual(usage.exactSpentAmount, {
      version: 1,
      unit: "MINOR_UNIT",
      numerator: "21",
      denominator: "2",
    });
    assert.deepEqual(usage.exactRemainingAmount, {
      version: 1,
      unit: "MINOR_UNIT",
      numerator: "179",
      denominator: "2",
    });
    const candidates = await budgets.projectTransactions(owner.owner.id, budget.id);
    assert.equal(candidates.items.length, 1);
    assert.equal(candidates.items[0]?.selected, true);
    assert.equal(candidates.editable, true);
    const notificationService = new NotificationService(prisma as never);
    const alertService = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
      notificationService,
    );
    const periodAlertBudget = await budgets.create(owner.owner.id, {
      title: "Alerte de période",
      scope: "PERIOD",
      walletId: owner.source.id,
      currencyCode: "XOF",
      limitAmount: "10",
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      idempotencyKey: randomUUID(),
    });
    await Promise.all([
      alertService.notifyBudgetUsage(owner.owner.id, periodAlertBudget.id),
      alertService.notifyBudgetUsage(owner.owner.id, periodAlertBudget.id),
    ]);
    const alertNotifications = () =>
      prisma.notification.findMany({
        where: { businessReference: periodAlertBudget.id, source: "client-budget" },
      });
    const recorded = await alertNotifications();
    assert.equal(recorded.length, 1);
    assert.equal(recorded[0]?.type, "client.budget.exceeded");
    assert.equal(recorded[0].recipientUserId, owner.owner.id);
    const notificationAudit = await prisma.notificationAudit.findFirstOrThrow({
      where: { notificationId: recorded[0].id },
    });
    assert.equal(notificationAudit.actorUserId, null);
    assert.deepEqual(notificationAudit.details, {
      category: "REMINDER",
      priority: "HIGH",
      actorKind: "SYSTEM",
      source: "client-budget",
    });
    await budgets.updateAlertPreferences(owner.owner.id, periodAlertBudget.id, {
      expectedRevision: 0,
      thresholds: [],
      exceeded: false,
    });
    await alertService.notifyBudgetUsage(owner.owner.id, periodAlertBudget.id);
    assert.equal((await alertNotifications()).length, 1);
    await budgets.updateAlertPreferences(owner.owner.id, periodAlertBudget.id, {
      expectedRevision: 1,
      thresholds: [],
      exceeded: true,
    });
    const failingAlertService = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
      {
        createWithClient: async (
          database: Prisma.TransactionClient,
          payload: Parameters<NotificationService["createWithClient"]>[1],
          actor: string | null,
        ) => {
          await notificationService.createWithClient(database, payload, actor);
          throw Error("isolated notification rollback");
        },
      } as never,
    );
    await assert.rejects(
      failingAlertService.notifyBudgetUsage(owner.owner.id, periodAlertBudget.id),
      /notification rollback/,
    );
    assert.equal((await alertNotifications()).length, 1);
    await alertService.notifyBudgetUsage(owner.owner.id, periodAlertBudget.id);
    assert.equal((await alertNotifications()).length, 2);
    await budgets.updateAlertPreferences(owner.owner.id, periodAlertBudget.id, {
      expectedRevision: 2,
      thresholds: [100],
      exceeded: true,
    });
    let changedAlertPreferences = false;
    const revisionRaceService = new BudgetService(
      {
        $transaction: async (
          write: (database: Prisma.TransactionClient) => Promise<unknown>,
          options: { isolationLevel?: "RepeatableRead"; maxWait: number; timeout: number },
        ) => {
          const result = await prisma.$transaction(write, options);
          if (options.isolationLevel === "RepeatableRead" && !changedAlertPreferences) {
            changedAlertPreferences = true;
            await budgets.updateAlertPreferences(owner.owner.id, periodAlertBudget.id, {
              expectedRevision: 3,
              thresholds: [],
              exceeded: false,
            });
          }
          return result;
        },
      } as never,
      { evaluateForClient: allowed.evaluate } as never,
      notificationService,
    );
    await revisionRaceService.notifyBudgetUsage(owner.owner.id, periodAlertBudget.id);
    assert.equal((await alertNotifications()).length, 2);
    const settingsBefore = await prisma.clientBudget.findUniqueOrThrow({
      where: { id: periodAlertBudget.id },
    });
    assert.equal((await budgets.settings(owner.owner.id, periodAlertBudget.id)).revision, 0);
    await assert.rejects(
      budgets.settings(stranger.owner.id, periodAlertBudget.id),
      /not available/,
    );
    await assert.rejects(
      budgets.updateSettings(stranger.owner.id, periodAlertBudget.id, {
        expectedRevision: 0,
        title: "Non",
        limitAmount: "20",
      }),
      /not available/,
    );
    await budgets.updateAlertPreferences(owner.owner.id, periodAlertBudget.id, {
      expectedRevision: 4,
      thresholds: [100],
      exceeded: true,
    });
    let changedSettings = false;
    const settingsRaceService = new BudgetService(
      {
        $transaction: async (
          write: (database: Prisma.TransactionClient) => Promise<unknown>,
          options: { isolationLevel?: "RepeatableRead"; maxWait: number; timeout: number },
        ) => {
          const result = await prisma.$transaction(write, options);
          if (options.isolationLevel === "RepeatableRead" && !changedSettings) {
            changedSettings = true;
            const race = await Promise.allSettled([
              budgets.updateSettings(owner.owner.id, periodAlertBudget.id, {
                expectedRevision: 0,
                title: "Nouveau A",
                limitAmount: "20",
              }),
              budgets.updateSettings(owner.owner.id, periodAlertBudget.id, {
                expectedRevision: 0,
                title: "Nouveau B",
                limitAmount: "30",
              }),
            ]);
            assert.equal(race.filter((value) => value.status === "fulfilled").length, 1);
            assert.equal(race.filter((value) => value.status === "rejected").length, 1);
          }
          return result;
        },
      } as never,
      { evaluateForClient: allowed.evaluate } as never,
      notificationService,
    );
    await settingsRaceService.notifyBudgetUsage(owner.owner.id, periodAlertBudget.id);
    assert.equal((await alertNotifications()).length, 2);
    const settingsWinner = await budgets.settings(owner.owner.id, periodAlertBudget.id);
    assert.equal(settingsWinner.revision, 1);
    await budgets.updateSettings(owner.owner.id, periodAlertBudget.id, {
      expectedRevision: 0,
      title: settingsWinner.title,
      limitAmount: settingsWinner.limitAmount,
    });
    assert.equal(
      await prisma.accessAudit.count({
        where: {
          targetType: "client_budget",
          targetId: periodAlertBudget.id,
          action: "budget.settings.changed",
        },
      }),
      1,
    );
    await assert.rejects(
      alertAuditFailure.updateSettings(owner.owner.id, periodAlertBudget.id, {
        expectedRevision: 1,
        title: "Rollback",
        limitAmount: "40",
        periodStart: "2030-01-01T00:00:00.000Z",
        periodEnd: "2030-01-31T23:59:59.999Z",
      }),
      /alert audit failure/,
    );
    assert.deepEqual(await budgets.settings(owner.owner.id, periodAlertBudget.id), settingsWinner);
    await budgets.updateSettings(owner.owner.id, periodAlertBudget.id, {
      expectedRevision: 1,
      title: "Grand objectif",
      limitAmount: "9007199254740993",
    });
    const settingsAfter = await prisma.clientBudget.findUniqueOrThrow({
      where: { id: periodAlertBudget.id },
    });
    assert.equal(settingsAfter.requestHash, settingsBefore.requestHash);
    assert.equal(settingsAfter.walletId, settingsBefore.walletId);
    assert.equal(settingsAfter.currencyCode, settingsBefore.currencyCode);
    assert.equal(settingsAfter.periodStart.toISOString(), settingsBefore.periodStart.toISOString());
    assert.equal(settingsAfter.periodEnd.toISOString(), settingsBefore.periodEnd.toISOString());
    assert.equal(settingsAfter.limitAmount, 9007199254740993n);
    assert.ok(settingsBefore.idempotencyKey);
    const creationReplay = await budgets.create(owner.owner.id, {
      title: "Alerte de période",
      scope: "PERIOD",
      walletId: owner.source.id,
      currencyCode: "XOF",
      limitAmount: "10",
      periodStart: input.periodStart,
      periodEnd: input.periodEnd,
      idempotencyKey: settingsBefore.idempotencyKey,
    });
    assert.equal(creationReplay.id, periodAlertBudget.id);
    assert.equal(creationReplay.title, "Alerte de période");
    assert.equal(creationReplay.limitAmount, 10n);
    const beforeReadOnlyAudit = await prisma.accessAudit.count({
      where: { targetType: "client_budget", targetId: budget.id },
    });
    for (const restrictedKey of ["budgets", "projects"]) {
      const readOnly = new BudgetService(
        prisma as never,
        {
          evaluateForClient: async (_userId: string, key: string) => ({
            ...(await allowed.evaluate()),
            mode: key === restrictedKey ? "READ_ONLY" : "ENABLED",
          }),
        } as never,
      );
      assert.equal(
        (await readOnly.projectTransactions(owner.owner.id, budget.id)).items[0]?.selected,
        true,
      );
      // A desired-state confirmation reads the existing link without changing it.
      await readOnly.setProjectTransaction(owner.owner.id, budget.id, posting.id, true);
      await assert.rejects(
        readOnly.setProjectTransaction(owner.owner.id, budget.id, posting.id, false),
        /capability/,
      );
      await assert.rejects(
        readOnly.setProjectTransaction(owner.owner.id, budget.id, foreign.id, true),
        /capability/,
      );
      await assert.rejects(
        readOnly.create(owner.owner.id, {
          ...input,
          idempotencyKey: randomUUID(),
        }),
        /capability/,
      );
      if (restrictedKey === "budgets")
        await assert.rejects(
          readOnly.updateSettings(owner.owner.id, budget.id, {
            expectedRevision: 0,
            title: "Refusé",
            limitAmount: "200",
          }),
          /capability/,
        );
      if (restrictedKey === "budgets")
        await assert.rejects(
          readOnly.updateAlertPreferences(owner.owner.id, budget.id, {
            expectedRevision: alertWinner.revision,
            thresholds: [],
            exceeded: false,
          }),
          /capability/,
        );
      if (restrictedKey === "budgets")
        await assert.rejects(
          readOnly.updateStatus(owner.owner.id, budget.id, "PAUSED"),
          /capability/,
        );
    }
    assert.equal(
      await prisma.accessAudit.count({
        where: { targetType: "client_budget", targetId: budget.id },
      }),
      beforeReadOnlyAudit,
    );
    assert.equal(
      await prisma.clientBudgetTransactionLink.count({ where: { budgetId: budget.id } }),
      1,
    );
    assert.equal(
      (await prisma.clientBudget.findUniqueOrThrow({ where: { id: budget.id } })).status,
      "ACTIVE",
    );
    assert.equal(
      (await prisma.clientProject.findUniqueOrThrow({ where: { id: project.id } })).currentAmount,
      9000n,
    );
    const failed = new BudgetService(
      {
        $transaction: (
          write: (db: Prisma.TransactionClient) => Promise<unknown>,
          options: { maxWait: number; timeout: number },
        ) =>
          prisma.$transaction(
            async (database) =>
              write({
                $queryRaw: database.$queryRaw.bind(database),
                clientBudget: database.clientBudget,
                wallet: database.wallet,
                clientProject: database.clientProject,
                ledgerTransaction: database.ledgerTransaction,
                clientBudgetTransactionLink: database.clientBudgetTransactionLink,
                accessAudit: {
                  create: () => {
                    throw Error("isolated classification audit failure");
                  },
                },
              } as never),
            options,
          ),
      } as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    await assert.rejects(
      failed.setProjectTransaction(owner.owner.id, budget.id, posting.id, false),
      /audit failure/,
    );
    assert.equal(
      await prisma.clientBudgetTransactionLink.count({ where: { budgetId: budget.id } }),
      1,
    );
    const link = await prisma.clientBudgetTransactionLink.findFirstOrThrow({
      where: { budgetId: budget.id },
    });
    await assert.rejects(
      prisma.clientBudgetTransactionLink.update({
        where: { id: link.id },
        data: { transactionId: foreign.id },
      }),
      /immutable/,
    );
    await Promise.all([
      budgets.setProjectTransaction(owner.owner.id, budget.id, posting.id, false),
      budgets.setProjectTransaction(owner.owner.id, budget.id, posting.id, false),
    ]);
    assert.equal(
      await prisma.clientBudgetTransactionLink.count({ where: { budgetId: budget.id } }),
      0,
    );
    assert.equal(
      await prisma.accessAudit.count({
        where: {
          targetType: "client_budget",
          targetId: budget.id,
          action: "budget.transaction.unlinked",
        },
      }),
      1,
    );
    assert.equal(
      (await budgets.usage(owner.owner.id)).find((item) => item.budgetId === budget.id)
        ?.spentAmount,
      "0",
    );
    const raced = await Promise.allSettled([
      budgets.setProjectTransaction(owner.owner.id, budget.id, posting.id, true),
      budgets.updateStatus(owner.owner.id, budget.id, "ARCHIVED"),
    ]);
    assert.equal(raced[1].status, "fulfilled");
    assert.equal((await budgets.projectTransactions(owner.owner.id, budget.id)).editable, false);
    assert.equal((await budgets.alertPreferences(owner.owner.id, budget.id)).editable, false);
    assert.equal((await budgets.settings(owner.owner.id, budget.id)).editable, false);
    await assert.rejects(
      budgets.updateSettings(owner.owner.id, budget.id, {
        expectedRevision: 0,
        title: "Refusé",
        limitAmount: "200",
      }),
      /cannot change/,
    );
    await assert.rejects(
      budgets.updateAlertPreferences(owner.owner.id, budget.id, {
        expectedRevision: alertWinner.revision,
        thresholds: [],
        exceeded: false,
      }),
      /cannot change/,
    );
    await assert.rejects(
      budgets.setProjectTransaction(owner.owner.id, budget.id, posting.id, true),
      /Archived/,
    );
    assert.equal(await prisma.ledgerTransaction.count(), beforeLedger);
  }
  {
    const audited = await fixture();
    const budgets = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const input = {
      title: "Titre privé non journalisé",
      scope: "PERIOD" as const,
      walletId: audited.source.id,
      currencyCode: "XOF",
      limitAmount: "100",
      periodStart: "2027-01-01T00:00:00.000Z",
      periodEnd: "2027-02-01T00:00:00.000Z",
      idempotencyKey: randomUUID(),
    };
    const beforeLedger = await prisma.ledgerTransaction.count();
    const created = await Promise.all([
      budgets.create(audited.owner.id, input),
      budgets.create(audited.owner.id, input),
    ]);
    assert.equal(created[0].id, created[1].id);
    const budgetId = created[0].id;
    const reloaded = (await budgets.list(audited.owner.id)).find((row) => row.id === budgetId);
    assert.ok(reloaded);
    assert.equal(reloaded.limitAmount, BigInt(input.limitAmount));
    assert.equal(reloaded.periodEnd.toISOString(), input.periodEnd);
    assert.equal(
      (await budgets.list(f.owner.id)).some((row) => row.id === budgetId),
      false,
    );
    const events = () =>
      prisma.accessAudit.findMany({
        where: { targetType: "client_budget", targetId: budgetId },
        orderBy: { createdAt: "asc" },
      });
    assert.equal((await events()).length, 1);
    const failedAudit = new BudgetService(
      {
        wallet: prisma.wallet,
        clientBudget: prisma.clientBudget,
        $transaction: (
          write: (database: Prisma.TransactionClient) => Promise<unknown>,
          options: { maxWait: number; timeout: number },
        ) =>
          prisma.$transaction(
            async (database) =>
              write({
                $queryRaw: database.$queryRaw.bind(database),
                clientBudget: database.clientBudget,
                accessAudit: {
                  create: () => {
                    throw Error("isolated budget audit failure");
                  },
                },
              } as never),
            options,
          ),
      } as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const failedKey = randomUUID();
    await assert.rejects(
      failedAudit.create(audited.owner.id, { ...input, idempotencyKey: failedKey }),
      /audit failure/,
    );
    assert.equal(
      await prisma.clientBudget.count({
        where: { ownerUserId: audited.owner.id, idempotencyKey: failedKey },
      }),
      0,
    );
    await assert.rejects(
      failedAudit.updateStatus(audited.owner.id, budgetId, "PAUSED"),
      /audit failure/,
    );
    assert.equal(
      (await prisma.clientBudget.findUniqueOrThrow({ where: { id: budgetId } })).status,
      "ACTIVE",
    );
    assert.equal((await events()).length, 1);
    await Promise.all([
      budgets.updateStatus(audited.owner.id, budgetId, "PAUSED"),
      budgets.updateStatus(audited.owner.id, budgetId, "PAUSED"),
    ]);
    assert.equal((await events()).length, 2);
    await prisma.$executeRaw`ALTER TABLE "access_audit" DISABLE TRIGGER "client_budget_access_audit_immutable"`;
    try {
      const missingKey = randomUUID();
      await assert.rejects(
        budgets.create(audited.owner.id, { ...input, idempotencyKey: missingKey }),
        /audit protection/,
      );
      assert.equal(
        await prisma.clientBudget.count({
          where: { ownerUserId: audited.owner.id, idempotencyKey: missingKey },
        }),
        0,
      );
      await assert.rejects(
        budgets.updateStatus(audited.owner.id, budgetId, "ACTIVE"),
        /audit protection/,
      );
      assert.equal(
        (await prisma.clientBudget.findUniqueOrThrow({ where: { id: budgetId } })).status,
        "PAUSED",
      );
      assert.equal((await events()).length, 2);
      assert.equal((await budgets.create(audited.owner.id, input)).id, budgetId);
    } finally {
      await prisma.$executeRaw`ALTER TABLE "access_audit" ENABLE TRIGGER "client_budget_access_audit_immutable"`;
    }
    await budgets.updateStatus(audited.owner.id, budgetId, "ARCHIVED");
    await budgets.updateStatus(audited.owner.id, budgetId, "ARCHIVED");
    assert.equal((await budgets.create(audited.owner.id, input)).status, "ARCHIVED");
    const audits = await events();
    assert.equal(audits.length, 3);
    assert.deepEqual(
      audits.map((event) => event.action),
      ["budget.created", "budget.status.changed", "budget.status.changed"],
    );
    assert.ok(audits.every((event) => event.actorUserId === audited.owner.id));
    assert.ok(!JSON.stringify(audits).includes(input.idempotencyKey));
    assert.ok(!JSON.stringify(audits).includes(input.title));
    const first = audits[0];
    assert.ok(first);
    await assert.rejects(
      prisma.accessAudit.update({ where: { id: first.id }, data: { reason: "rewritten" } }),
      /immutable/,
    );
    await assert.rejects(prisma.accessAudit.delete({ where: { id: first.id } }), /immutable/);
    const unrelated = await prisma.accessAudit.create({
      data: { actorUserId: audited.owner.id, action: "isolated.test", targetType: "isolated_test" },
    });
    await assert.rejects(
      prisma.accessAudit.update({
        where: { id: unrelated.id },
        data: { targetType: "client_budget", targetId: budgetId },
      }),
      /reclassified/,
    );
    await prisma.accessAudit.update({
      where: { id: unrelated.id },
      data: { reason: "unrelated audit remains governed by its own policy" },
    });
    await prisma.accessAudit.delete({ where: { id: unrelated.id } });
    assert.equal(await prisma.ledgerTransaction.count(), beforeLedger);
  }
  {
    const payer = await fixture();
    const owner = await fixture();
    const budgets = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const group = await prisma.expenseGroup.create({
      data: {
        countryCode: context.countryCode,
        environment: context.environment,
        publicReference: randomUUID(),
        ownerUserId: owner.owner.id,
        name: "Voyage partagé",
        memberships: {
          create: [
            { userId: owner.owner.id, role: "OWNER" },
            { userId: payer.owner.id, role: "MEMBER" },
          ],
        },
      },
    });
    const input = {
      title: "Mes dépenses du groupe",
      scope: "GROUP" as const,
      scopeValue: group.id,
      walletId: payer.source.id,
      currencyCode: "XOF",
      limitAmount: "200",
      periodStart: new Date(Date.now() - 86400000).toISOString(),
      periodEnd: new Date(Date.now() + 86400000).toISOString(),
    };
    assert.deepEqual((await budgets.groups(payer.owner.id, payer.source.id)).items, [
      { id: group.id, name: group.name },
    ]);
    const budget = await budgets.create(payer.owner.id, input);
    assert.equal((await budgets.usage(payer.owner.id))[0]?.spentAmount, "0");
    const posting = await ledger.postTransaction(
      {
        ...context,
        journalCode: "GENERAL",
        type: "TEST_GROUP_BUDGET",
        idempotencyKey: randomUUID(),
        description: "Isolated group budget",
        source: "test",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: payer.source.ledgerAccountId,
            direction: "DEBIT",
            amount: "100",
            label: "test",
          },
          { accountId: payer.treasury.id, direction: "CREDIT", amount: "100", label: "test" },
        ],
      },
      payer.owner.id,
    );
    await prisma.expenseShare.create({
      data: {
        ...context,
        publicReference: randomUUID(),
        creatorUserId: payer.owner.id,
        sourceTransactionId: posting.id,
        expenseGroupId: group.id,
        totalAmount: 100n,
        status: "CANCELLED",
      },
    });
    // Declared debt without a source transaction is not real spending.
    await prisma.expenseShare.create({
      data: {
        ...context,
        publicReference: randomUUID(),
        creatorUserId: payer.owner.id,
        expenseGroupId: group.id,
        totalAmount: 500n,
      },
    });
    const beforeUsage = await prisma.ledgerTransaction.count();
    const usage = (await budgets.usage(payer.owner.id)).find((item) => item.budgetId === budget.id);
    assert.ok(usage);
    assert.equal(usage.spentAmount, "100");
    assert.equal(usage.remainingAmount, "100");
    assert.ok(
      (await budgets.csv(payer.owner.id, budget.id)).bytes
        .toString()
        .includes(
          '"SPENT","","","Counted posted debits, not necessarily the full transaction amount",100\r\n',
        ),
    );
    assert.equal(await prisma.ledgerTransaction.count(), beforeUsage);
    await prisma.expenseGroupMember.deleteMany({
      where: { expenseGroupId: group.id, userId: payer.owner.id },
    });
    assert.deepEqual((await budgets.groups(payer.owner.id, payer.source.id)).items, []);
    assert.deepEqual(await budgets.usage(payer.owner.id), []);
    await assert.rejects(budgets.csv(payer.owner.id, budget.id), /group is not available/);
    await assert.rejects(
      budgets.create(payer.owner.id, { ...input, title: "Après révocation" }),
      /group is not available/,
    );
  }
  {
    const isolated = await fixture();
    const budgetService = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const input = {
      title: "Snapshot",
      walletId: isolated.source.id,
      currencyCode: "XOF",
      limitAmount: "1000",
      periodStart: new Date(Date.now() - 86400000).toISOString(),
      periodEnd: new Date(Date.now() + 86400000).toISOString(),
    };
    const period = await budgetService.create(isolated.owner.id, { ...input, scope: "PERIOD" });
    const category = await budgetService.create(isolated.owner.id, {
      ...input,
      scope: "CATEGORY",
      scopeValue: "Transport",
    });
    const post = (amount: string) =>
      ledger.postTransaction(
        {
          ...context,
          journalCode: "GENERAL",
          type: "TEST_BUDGET_SNAPSHOT",
          idempotencyKey: randomUUID(),
          description: "Isolated snapshot test",
          source: "test",
          effectiveAt: new Date().toISOString(),
          entries: [
            {
              accountId: isolated.source.ledgerAccountId,
              direction: "DEBIT",
              amount,
              label: "test",
            },
            { accountId: isolated.treasury.id, direction: "CREDIT", amount, label: "test" },
          ],
        },
        isolated.owner.id,
      );
    const posting = await post("100");
    const allocation = await prisma.clientTransactionCategorySplit.create({
      data: {
        ownerUserId: isolated.owner.id,
        transactionId: posting.id,
        category: "Transport",
        amount: 100n,
        currencyCode: "XOF",
      },
    });
    let selected: () => void;
    let resume: () => void = () => {
      throw Error("Snapshot barrier not initialized");
    };
    const firstRead = new Promise<void>((resolve) => {
      selected = resolve;
    });
    const continueRead = new Promise<void>((resolve) => {
      resume = resolve;
    });
    const concurrent = new BudgetService(
      {
        $transaction: (
          read: (database: Prisma.TransactionClient) => Promise<unknown>,
          options: { isolationLevel: "RepeatableRead"; maxWait: number; timeout: number },
        ) =>
          prisma.$transaction(
            async (database) =>
              read({
                $executeRaw: database.$executeRaw.bind(database),
                clientTransactionCategory: database.clientTransactionCategory,
                clientTransactionCategorySplit: database.clientTransactionCategorySplit,
                ledgerEntry: database.ledgerEntry,
                clientBudget: {
                  findMany: async (args: Prisma.ClientBudgetFindManyArgs) => {
                    const mode = await database.$queryRaw<
                      { transaction_read_only: string }[]
                    >`SHOW transaction_read_only`;
                    assert.equal(mode[0]?.transaction_read_only, "on");
                    const budgets = await database.clientBudget.findMany(args);
                    selected();
                    await continueRead;
                    return budgets;
                  },
                },
              } as never),
            options,
          ),
      } as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const pending = concurrent.usage(isolated.owner.id);
    try {
      await Promise.race([
        firstRead,
        pending.then(() => {
          throw Error("Snapshot completed before barrier");
        }),
      ]);
      await post("50");
      await prisma.$transaction([
        prisma.clientBudget.update({ where: { id: period.id }, data: { limitAmount: 2000n } }),
        prisma.clientTransactionCategorySplit.update({
          where: { id: allocation.id },
          data: { category: "Loisirs" },
        }),
      ]);
    } finally {
      resume();
    }
    const original = await pending;
    assert.equal(original.find((item) => item.budgetId === period.id)?.spentAmount, "100");
    assert.equal(original.find((item) => item.budgetId === period.id)?.limitAmount, "1000");
    assert.equal(original.find((item) => item.budgetId === category.id)?.spentAmount, "100");
    const beforeNext = await prisma.ledgerTransaction.count();
    const refreshed = await budgetService.usage(isolated.owner.id);
    assert.equal(refreshed.find((item) => item.budgetId === period.id)?.spentAmount, "150");
    assert.equal(refreshed.find((item) => item.budgetId === period.id)?.limitAmount, "2000");
    assert.equal(refreshed.find((item) => item.budgetId === category.id)?.spentAmount, "0");
    assert.equal(await prisma.ledgerTransaction.count(), beforeNext);
  }
  {
    const payer = await fixture();
    const seller = await fixture();
    const budgetService = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const merchant = await prisma.merchantProfile.create({
      data: {
        ...context,
        publicReference: randomUUID(),
        ownerUserId: seller.owner.id,
        settlementWalletId: seller.source.id,
        tradeName: "Épicerie test",
        legalName: "Isolated merchant",
        categoryCode: "GROCERY",
      },
    });
    assert.deepEqual((await budgetService.merchants(payer.owner.id, payer.source.id)).items, []);
    const posting = await ledger.postTransaction(
      {
        ...context,
        journalCode: "GENERAL",
        type: "TEST_MERCHANT_PAYMENT",
        idempotencyKey: randomUUID(),
        description: "Isolated merchant payment",
        source: "test",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: payer.source.ledgerAccountId,
            direction: "DEBIT",
            amount: "10",
            label: "test",
          },
          {
            accountId: seller.source.ledgerAccountId,
            direction: "CREDIT",
            amount: "10",
            label: "test",
          },
        ],
      },
      payer.owner.id,
    );
    await prisma.payment.create({
      data: {
        ...context,
        publicReference: randomUUID(),
        status: "COMPLETED",
        payerWalletId: payer.source.id,
        payeeWalletId: seller.source.id,
        amount: 10n,
        description: "Isolated test",
        idempotencyKey: randomUUID(),
        requestHash: "a".repeat(64),
        initiatedByUserId: payer.owner.id,
        ledgerTransactionId: posting.id,
        completedAt: new Date(),
      },
    });
    assert.deepEqual((await budgetService.merchants(payer.owner.id, payer.source.id)).items, [
      { id: merchant.id, name: merchant.tradeName },
    ]);
    await assert.rejects(
      budgetService.merchants(seller.owner.id, payer.source.id),
      /wallet is not available/,
    );
    const budget = await budgetService.create(payer.owner.id, {
      title: "Épicerie",
      scope: "MERCHANT",
      scopeValue: merchant.id,
      walletId: payer.source.id,
      currencyCode: "XOF",
      limitAmount: "100",
      periodStart: new Date(Date.now() - 86400000).toISOString(),
      periodEnd: new Date(Date.now() + 86400000).toISOString(),
      idempotencyKey: randomUUID(),
    });
    const beforeUsage = await prisma.ledgerTransaction.count();
    const usage = (await budgetService.usage(payer.owner.id)).find(
      (item) => item.budgetId === budget.id,
    );
    assert.ok(usage);
    assert.equal(usage.spentAmount, "10");
    assert.equal(usage.remainingAmount, "90");
    assert.ok(
      (await budgetService.csv(payer.owner.id, budget.id)).bytes
        .toString()
        .includes(
          '"SPENT","","","Counted posted debits, not necessarily the full transaction amount",10\r\n',
        ),
    );
    assert.equal(await prisma.ledgerTransaction.count(), beforeUsage);
  }
  {
    const budgetService = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const input = {
      title: "Transport",
      scope: "PERIOD" as const,
      walletId: f.source.id,
      currencyCode: "XOF",
      limitAmount: "9007199254740993",
      periodStart: "2027-01-01T00:00:00.000Z",
      periodEnd: "2027-02-01T00:00:00.000Z",
      idempotencyKey: randomUUID(),
    };
    const ledgerCount = await prisma.ledgerTransaction.count();
    const [a, b] = await Promise.all([
      budgetService.create(f.owner.id, input),
      budgetService.create(f.owner.id, input),
    ]);
    assert.equal(a.id, b.id);
    assert.equal(
      await prisma.clientBudget.count({
        where: { ownerUserId: f.owner.id, idempotencyKey: input.idempotencyKey },
      }),
      1,
    );
    assert.equal(a.limitAmount.toString(), input.limitAmount);
    assert.ok(!("requestHash" in a) && !("idempotencyKey" in a));
    await budgetService.updateStatus(f.owner.id, a.id, "ARCHIVED");
    const restarted = new BudgetService(
      prisma as never,
      {
        evaluateForClient: () => {
          throw Error("must not start a new operation");
        },
      } as never,
    );
    assert.equal((await restarted.create(f.owner.id, input)).status, "ARCHIVED");
    await assert.rejects(
      restarted.create(f.owner.id, { ...input, limitAmount: "1" }),
      /another budget request/,
    );
    await assert.rejects(
      prisma.clientBudget.update({ where: { id: a.id }, data: { requestHash: "a".repeat(64) } }),
    );
    await assert.rejects(
      prisma.clientBudget.update({ where: { id: a.id }, data: { idempotencyKey: randomUUID() } }),
    );
    await assert.rejects(
      prisma.clientBudget.create({
        data: {
          ownerUserId: f.owner.id,
          walletId: f.source.id,
          title: "Invalid",
          scope: "PERIOD",
          currencyCode: "XOF",
          limitAmount: 1n,
          periodStart: new Date(input.periodStart),
          periodEnd: new Date(input.periodEnd),
          idempotencyKey: randomUUID(),
        },
      }),
    );
    const other = await fixture();
    const otherBudget = await budgetService.create(other.owner.id, {
      ...input,
      walletId: other.source.id,
    });
    assert.notEqual(otherBudget.id, a.id);
    for (const [initial, target] of [
      ["ACTIVE", "PAUSED"],
      ["PAUSED", "ACTIVE"],
    ] as const) {
      const raced = await budgetService.create(f.owner.id, {
        ...input,
        idempotencyKey: randomUUID(),
      });
      if (initial === "PAUSED") await budgetService.updateStatus(f.owner.id, raced.id, initial);
      let arrived = 0;
      let release!: () => void;
      const barrier = new Promise<void>((resolve) => {
        release = resolve;
      });
      const racingService = new BudgetService(
        {
          clientBudget: {
            findFirst: (args: Prisma.ClientBudgetFindFirstArgs) =>
              prisma.clientBudget.findFirst(args),
          },
          $transaction: (
            write: (database: Prisma.TransactionClient) => Promise<unknown>,
            options: { maxWait: number; timeout: number },
          ) =>
            prisma.$transaction(
              async (database) =>
                write({
                  $queryRaw: database.$queryRaw.bind(database),
                  accessAudit: database.accessAudit,
                  clientBudget: {
                    findFirst: (args: Prisma.ClientBudgetFindFirstArgs) =>
                      database.clientBudget.findFirst(args),
                    updateMany: async (args: Prisma.ClientBudgetUpdateManyArgs) => {
                      if (++arrived === 2) release();
                      await barrier;
                      return database.clientBudget.updateMany(args);
                    },
                  },
                } as never),
              options,
            ),
        } as never,
        { evaluateForClient: allowed.evaluate } as never,
      );
      const results = await Promise.allSettled([
        racingService.updateStatus(f.owner.id, raced.id, target),
        racingService.updateStatus(f.owner.id, raced.id, "ARCHIVED"),
      ]);
      assert.equal(arrived, 2);
      assert.ok(results.some((result) => result.status === "fulfilled"));
      const afterRace = await prisma.clientBudget.findUniqueOrThrow({ where: { id: raced.id } });
      if (results[1].status === "fulfilled") assert.equal(afterRace.status, "ARCHIVED");
      // A losing archive reports conflict; an explicit fresh request may then archive.
      await budgetService.updateStatus(f.owner.id, raced.id, "ARCHIVED");
      const archived = await prisma.clientBudget.findUniqueOrThrow({ where: { id: raced.id } });
      const verified = await budgetService.updateStatus(f.owner.id, raced.id, "ARCHIVED");
      assert.equal(verified.status, "ARCHIVED");
      assert.equal(
        (
          await prisma.clientBudget.findUniqueOrThrow({ where: { id: raced.id } })
        ).updatedAt.getTime(),
        archived.updatedAt.getTime(),
      );
      for (const status of ["ACTIVE", "PAUSED"] as const) {
        await assert.rejects(
          prisma.clientBudget.update({ where: { id: raced.id }, data: { status } }),
        );
        await assert.rejects(
          budgetService.updateStatus(f.owner.id, raced.id, status),
          /cannot transition/,
        );
      }
      await assert.rejects(
        budgetService.updateStatus(other.owner.id, raced.id, "ARCHIVED"),
        /cannot transition/,
      );
    }
    const { idempotencyKey: _key, ...legacy } = input;
    void _key;
    await budgetService.create(f.owner.id, legacy);
    await budgetService.create(f.owner.id, legacy);
    assert.equal(
      await prisma.clientBudget.count({ where: { ownerUserId: f.owner.id, idempotencyKey: null } }),
      2,
    );
    // Ignore only the other fixture's opening Ledger transaction, not any budget write.
    assert.equal(await prisma.ledgerTransaction.count(), ledgerCount + 1);
  }
  {
    const replay = await fixture();
    const budgetService = new BudgetService(
      prisma as never,
      { evaluateForClient: allowed.evaluate } as never,
    );
    const period = {
      periodStart: new Date(Date.now() - 86_400_000).toISOString(),
      periodEnd: new Date(Date.now() + 86_400_000).toISOString(),
    };
    for (const scope of ["PERIOD", "CATEGORY"] as const)
      await budgetService.create(replay.owner.id, {
        ...period,
        title: "École",
        scope,
        scopeValue: "École",
        walletId: replay.source.id,
        currencyCode: "XOF",
        limitAmount: "1",
        idempotencyKey: randomUUID(),
      });
    const posting = await ledger.postTransaction(
      {
        ...context,
        journalCode: "GENERAL",
        type: "TEST_BUDGET_FRACTION",
        precisionVersion: 2,
        idempotencyKey: randomUUID(),
        description: "Budget exact usage",
        source: "test",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: replay.source.ledgerAccountId,
            direction: "DEBIT",
            amount: "0",
            fractionalAtoms: 5000,
            label: "Test",
          },
          {
            accountId: replay.treasury.id,
            direction: "CREDIT",
            amount: "0",
            fractionalAtoms: 5000,
            label: "Test",
          },
        ],
      },
      replay.owner.id,
    );
    await prisma.clientTransactionCategory.create({
      data: { ownerUserId: replay.owner.id, transactionId: posting.id, category: "e\u0301cole" },
    });
    const beforeUsage = await prisma.ledgerTransaction.count();
    const usages = await budgetService.usage(replay.owner.id);
    assert.equal(usages.length, 2);
    for (const usage of usages) {
      assert.equal(usage.precisionVersion, 2);
      assert.deepEqual(usage.exactSpentAmount, {
        version: 1,
        unit: "MINOR_UNIT",
        numerator: "1",
        denominator: "2",
      });
      assert.deepEqual(usage.exactRemainingAmount, {
        version: 1,
        unit: "MINOR_UNIT",
        numerator: "1",
        denominator: "2",
      });
      assert.equal(usage.exceeded, false);
    }
    assert.equal(await prisma.ledgerTransaction.count(), beforeUsage);
    const input = {
      sourceWalletId: replay.source.id,
      amount: "100",
      frequency: "MONTHLY" as const,
      firstExecutionAt: new Date(Date.now() + 86_400_000).toISOString(),
      idempotencyKey: randomUUID(),
    };
    const created = await service.createRule(replay.owner.id, replay.vault.id, input);
    await prisma.clientSavingsRule.update({
      where: { id: created.id },
      data: { status: "PAUSED", nextExecutionAt: new Date("2000-01-01T00:00:00.000Z") },
    });
    await service.setStatus(replay.owner.id, replay.vault.id, "PAUSED");
    const ledgerCount = await prisma.ledgerTransaction.count();
    const restarted = new SavingsService(prisma as never, allowed as never, ledger);
    const recovered = await restarted.createRule(replay.owner.id, replay.vault.id, input);
    assert.equal(recovered.id, created.id);
    assert.equal(recovered.status, "PAUSED");
    assert.equal(await prisma.clientSavingsRule.count({ where: { vaultId: replay.vault.id } }), 1);
    assert.equal(await prisma.ledgerTransaction.count(), ledgerCount);
    await assert.rejects(
      restarted.createRule(replay.owner.id, replay.vault.id, { ...input, amount: "101" }),
      /another request/,
    );
  }
  {
    const shared = await fixture(),
      contributor = await fixture(),
      viewer = await fixture(),
      outsider = await fixture();
    await service.addParticipant(shared.owner.id, shared.vault.id, {
      userId: contributor.owner.id,
      role: "CONTRIBUTOR",
    });
    await service.addParticipant(shared.owner.id, shared.vault.id, {
      userId: viewer.owner.id,
      role: "VIEWER",
    });
    assert.equal(
      (await service.list(shared.owner.id)).find((item) => item.id === shared.vault.id)?.accessRole,
      "OWNER",
    );
    assert.equal(
      (await service.list(contributor.owner.id)).find((item) => item.id === shared.vault.id)
        ?.accessRole,
      "CONTRIBUTOR",
    );
    assert.equal(
      (await service.list(viewer.owner.id)).find((item) => item.id === shared.vault.id)?.accessRole,
      "VIEWER",
    );
    assert.equal(
      (await service.list(outsider.owner.id)).some((item) => item.id === shared.vault.id),
      false,
    );
    await service.fund(contributor.owner.id, shared.vault.id, {
      walletId: contributor.source.id,
      amount: "20",
      idempotencyKey: randomUUID(),
    });
    await assert.rejects(
      service.fund(viewer.owner.id, shared.vault.id, {
        walletId: viewer.source.id,
        amount: "1",
        idempotencyKey: randomUUID(),
      }),
      /access was not found/,
    );
    await assert.rejects(
      service.withdraw(contributor.owner.id, shared.vault.id, {
        walletId: contributor.source.id,
        amount: "1",
        idempotencyKey: randomUUID(),
      }),
      /not found/,
    );
    const withdrawal = await service.requestWithdrawal(contributor.owner.id, shared.vault.id, {
      walletId: contributor.source.id,
      amount: "5",
      idempotencyKey: randomUUID(),
    });
    assert.equal(withdrawal.status, "PENDING");
    await assert.rejects(
      service.setStatus(contributor.owner.id, shared.vault.id, "PAUSED"),
      /not found/,
    );
    const countBeforeRevocation = await prisma.ledgerTransaction.count();
    const revokedDuringRead = new SavingsService(
      {
        clientSavingsVault: prisma.clientSavingsVault,
        wallet: prisma.wallet,
        ledgerTransaction: prisma.ledgerTransaction,
        $transaction: prisma.$transaction.bind(prisma),
        clientSavingsVaultParticipant: {
          findFirst: async (args: Prisma.ClientSavingsVaultParticipantFindFirstArgs) => {
            const snapshot = await prisma.clientSavingsVaultParticipant.findFirst(args);
            await prisma.clientSavingsVaultParticipant.update({
              where: { vaultId_userId: { vaultId: shared.vault.id, userId: contributor.owner.id } },
              data: { status: "REMOVED" },
            });
            return snapshot;
          },
        },
      } as never,
      allowed as never,
      ledger,
    );
    await assert.rejects(
      revokedDuringRead.fund(contributor.owner.id, shared.vault.id, {
        walletId: contributor.source.id,
        amount: "1",
        idempotencyKey: randomUUID(),
      }),
      /not active/,
    );
    assert.equal(await prisma.ledgerTransaction.count(), countBeforeRevocation);
    await prisma.clientSavingsVaultParticipant.update({
      where: { vaultId_userId: { vaultId: shared.vault.id, userId: contributor.owner.id } },
      data: { status: "REMOVED" },
    });
    assert.equal(
      (await service.list(contributor.owner.id)).some((item) => item.id === shared.vault.id),
      false,
    );
    await assert.rejects(
      service.fund(contributor.owner.id, shared.vault.id, {
        walletId: contributor.source.id,
        amount: "1",
        idempotencyKey: randomUUID(),
      }),
      /access was not found/,
    );
    await prisma.clientSavingsVault.update({
      where: { id: shared.vault.id },
      data: { visibility: "PRIVATE" },
    });
    assert.equal(
      (await service.list(viewer.owner.id)).some((item) => item.id === shared.vault.id),
      false,
    );
  }
  {
    // Reconstruct historical split commits with the real Ledger, in this isolated database only.
    const legacy = await fixture();
    const inspection = new SavingsReconciliationService(prisma as never);
    await service.fund(legacy.owner.id, legacy.vault.id, {
      walletId: legacy.source.id,
      amount: "100",
      idempotencyKey: randomUUID(),
    });
    const request = await prisma.clientSavingsVaultWithdrawalRequest.create({
      data: {
        vaultId: legacy.vault.id,
        requesterUserId: legacy.owner.id,
        destinationWalletId: legacy.source.id,
        amount: 25n,
        idempotencyKey: randomUUID(),
        requestHash: "a".repeat(64),
      },
    });
    assert.equal((await inspection.withdrawal(request.id)).proof, "ABSENT");
    const instant = new Date("2026-01-31T12:00:00.000Z");
    const posted = await ledger.postTransaction(
      savingsMovementPosting(
        { id: legacy.vault.id, wallet: legacy.savingsWallet },
        legacy.source,
        25n,
        `savings:withdrawal-request:${request.id}`,
        "SAVINGS_VAULT_SHARED_WITHDRAWAL",
        "Retrait approuvé du coffre partagé",
        true,
        instant,
      ),
      legacy.owner.id,
    );
    const beforeCount = await prisma.ledgerTransaction.count();
    for (let attempt = 0; attempt < 2; attempt++) {
      const diagnosis = await inspection.withdrawal(request.id);
      assert.equal(diagnosis.proof, "CONFIRMED");
      assert.equal(diagnosis.requiresReview, true);
      assert.equal(diagnosis.canRepairAutomatically, false);
    }
    assert.equal(
      (
        await prisma.clientSavingsVaultWithdrawalRequest.findUniqueOrThrow({
          where: { id: request.id },
        })
      ).status,
      "PENDING",
    );
    assert.equal(await prisma.ledgerTransaction.count(), beforeCount);
    const reviews = new SavingsReconciliationReviewService(prisma as never, inspection);
    const repairs = new SavingsReconciliationRepairService(prisma as never, inspection);
    const proposal = await reviews.propose(
      "WITHDRAWAL",
      request.id,
      legacy.owner.id,
      "Contrôler la preuve historique",
    );
    assert.equal(
      (
        await reviews.propose(
          "WITHDRAWAL",
          request.id,
          legacy.owner.id,
          "Contrôler la preuve historique",
        )
      ).id,
      proposal.id,
    );
    await assert.rejects(
      reviews.decide(proposal.id, legacy.owner.id, true, "Vérification du dossier"),
      /maker cannot/,
    );
    await assert.rejects(
      prisma.clientSavingsReconciliationReview.update({
        where: { id: proposal.id },
        data: { evidenceHash: "f".repeat(64) },
      }),
    );
    await assert.rejects(
      prisma.clientSavingsReconciliationReview.delete({ where: { id: proposal.id } }),
    );
    await assert.rejects(
      prisma.clientSavingsReconciliationReview.update({
        where: { id: proposal.id },
        data: {
          status: "APPROVED",
          reviewedByUserId: legacy.owner.id,
          reviewedAt: new Date(),
          reviewReason: "Tentative de validation propre",
        },
      }),
    );
    const decisions = await Promise.allSettled([
      reviews.decide(proposal.id, f.owner.id, true, "Preuve contrôlée séparément"),
      reviews.decide(proposal.id, f.owner.id, false, "Rejet de contrôle concurrent"),
    ]);
    assert.equal(decisions.filter((result) => result.status === "fulfilled").length, 1);
    const decided = await reviews.get(proposal.id);
    assert.ok(["APPROVED", "REJECTED"].includes(decided.status));
    await assert.rejects(
      prisma.clientSavingsReconciliationReview.update({
        where: { id: proposal.id },
        data: { reviewReason: "Tentative de modification finale" },
      }),
    );
    assert.equal(await prisma.accessAudit.count({ where: { targetId: proposal.id } }), 2);
    await assert.rejects(
      reviews.decide(proposal.id, f.owner.id, true, "Décision déjà finalisée"),
      /already decided/,
    );
    assert.equal(await prisma.ledgerTransaction.count(), beforeCount);
    assert.equal(
      (
        await prisma.clientSavingsVaultWithdrawalRequest.findUniqueOrThrow({
          where: { id: request.id },
        })
      ).status,
      "PENDING",
    );
    let approvedWithdrawalId = proposal.id;
    if (decided.status !== "APPROVED") {
      await assert.rejects(
        repairs.execute(proposal.id, f.owner.id, "Réparer le retrait historique"),
        /independent/,
      );
      await prisma.clientSavingsVaultWithdrawalRequest.update({
        where: { id: request.id },
        data: { decisionReason: "Nouvelle inspection isolée" },
      });
      const fresh = await reviews.propose(
        "WITHDRAWAL",
        request.id,
        legacy.owner.id,
        "Nouvelle revue du retrait",
      );
      await reviews.decide(fresh.id, f.owner.id, true, "Preuve du retrait contrôlée");
      approvedWithdrawalId = fresh.id;
    }
    await assert.rejects(
      repairs.execute(approvedWithdrawalId, legacy.owner.id, "Réparer le retrait historique"),
      /independent/,
    );
    const withdrawalReceipt = await repairs.execute(
      approvedWithdrawalId,
      f.owner.id,
      "Réparer le retrait historique",
    );
    assert.equal(withdrawalReceipt.ledgerTransactionId, posted.id);
    assert.equal(
      (await repairs.execute(approvedWithdrawalId, f.owner.id, "Réparer le retrait historique")).id,
      withdrawalReceipt.id,
    );
    await assert.rejects(
      repairs.execute(approvedWithdrawalId, f.owner.id, "Autre intention de réparation"),
      /another intent/,
    );
    await assert.rejects(
      prisma.clientSavingsReconciliationResolution.update({
        where: { id: withdrawalReceipt.id },
        data: { reason: "Écraser le reçu historique" },
      }),
    );
    await assert.rejects(
      prisma.clientSavingsReconciliationResolution.delete({ where: { id: withdrawalReceipt.id } }),
    );
    assert.equal(await prisma.ledgerTransaction.count(), beforeCount);
    const fixed = await prisma.clientSavingsVaultWithdrawalRequest.findUniqueOrThrow({
      where: { id: request.id },
    });
    assert.equal(fixed.status, "EXECUTED");
    assert.ok(fixed.decidedAt);
    assert.ok(fixed.executedAt);
    assert.notEqual(fixed.decidedAt.getTime(), instant.getTime());
    assert.equal((await inspection.withdrawal(request.id)).requiresReview, false);
    const rule = await prisma.clientSavingsRule.create({
      data: {
        vaultId: legacy.vault.id,
        sourceWalletId: legacy.source.id,
        amount: 10n,
        frequency: "MONTHLY",
        nextExecutionAt: instant,
        status: "PAUSED",
        idempotencyKey: randomUUID(),
        requestHash: "b".repeat(64),
      },
    });
    const run = await prisma.clientSavingsRuleRun.create({
      data: {
        ruleId: rule.id,
        scheduledAt: instant,
        status: "FAILED",
        failureCode: "RECONCILIATION_REQUIRED",
      },
    });
    await ledger.postTransaction(
      savingsMovementPosting(
        { id: legacy.vault.id, wallet: legacy.savingsWallet },
        legacy.source,
        10n,
        `savings:rule:${rule.id}:${instant.toISOString()}`,
        "SAVINGS_VAULT_RULE_FUND",
        "Alimentation automatique du coffre",
        false,
        instant,
      ),
      legacy.owner.id,
    );
    assert.equal((await inspection.ruleRun(run.id)).proof, "CONFIRMED");
    assert.equal((await inspection.ruleRun(run.id)).requiresReview, true);
    const ruleReview = await reviews.propose(
      "RULE_RUN",
      run.id,
      legacy.owner.id,
      "Vérifier le calendrier ancien",
    );
    await prisma.clientSavingsRule.update({
      where: { id: rule.id },
      data: { failureAttempts: { increment: 1 } },
    });
    await assert.rejects(
      reviews.decide(ruleReview.id, f.owner.id, true, "Valider une preuve ancienne"),
      /evidence changed/,
    );
    assert.equal((await reviews.get(ruleReview.id)).status, "OPEN");
    // A checker can reject an obsolete proposal, but cannot approve its stale fingerprint.
    assert.equal(
      (await reviews.decide(ruleReview.id, f.owner.id, false, "Rejet de la preuve périmée")).status,
      "REJECTED",
    );
    const revised = await reviews.propose(
      "RULE_RUN",
      run.id,
      legacy.owner.id,
      "Nouvelle capture du calendrier",
    );
    assert.notEqual(revised.id, ruleReview.id);
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION reject_savings_review_test_audit() RETURNS trigger AS $$ BEGIN IF NEW.action LIKE 'savings.reconciliation.%' THEN RAISE EXCEPTION 'test audit unavailable'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER reject_savings_review_test_audit BEFORE INSERT ON access_audit FOR EACH ROW EXECUTE FUNCTION reject_savings_review_test_audit()`,
    );
    try {
      await assert.rejects(
        reviews.decide(revised.id, f.owner.id, true, "Nouvelle preuve contrôlée"),
      );
      assert.equal((await reviews.get(revised.id)).status, "OPEN");
      assert.equal(await prisma.accessAudit.count({ where: { targetId: revised.id } }), 1);
    } finally {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER reject_savings_review_test_audit ON access_audit`,
      );
      await prisma.$executeRawUnsafe(`DROP FUNCTION reject_savings_review_test_audit()`);
    }
    assert.equal(
      (await reviews.decide(revised.id, f.owner.id, true, "Nouvelle preuve contrôlée")).status,
      "APPROVED",
    );
    assert.equal(
      (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: rule.id } }))
        .completedOccurrences,
      0,
    );
    const ledgerBeforeRepair = await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { sequence: "asc" } } },
    });
    // A failed audit must roll back the repaired run, rule cursor and resolution receipt together.
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION reject_savings_repair_audit() RETURNS trigger AS $$ BEGIN IF NEW.action='savings.reconciliation.repaired' THEN RAISE EXCEPTION 'test repair audit unavailable'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER reject_savings_repair_audit BEFORE INSERT ON access_audit FOR EACH ROW EXECUTE FUNCTION reject_savings_repair_audit()`,
    );
    try {
      await assert.rejects(repairs.execute(revised.id, f.owner.id, "Réparer le calendrier ancien"));
      assert.equal(
        (await prisma.clientSavingsRuleRun.findUniqueOrThrow({ where: { id: run.id } })).status,
        "FAILED",
      );
      assert.equal(
        await prisma.clientSavingsReconciliationResolution.count({
          where: { reviewId: revised.id },
        }),
        0,
      );
      assert.equal(
        (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: rule.id } }))
          .completedOccurrences,
        0,
      );
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER reject_savings_repair_audit ON access_audit`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION reject_savings_repair_audit()`);
    }
    const concurrentRepairs = await Promise.allSettled([
      repairs.execute(revised.id, f.owner.id, "Réparer le calendrier ancien"),
      repairs.execute(revised.id, f.owner.id, "Réparer le calendrier ancien"),
    ]);
    assert.ok(concurrentRepairs.some((result) => result.status === "fulfilled"));
    const ruleReceipt = await repairs.execute(
      revised.id,
      f.owner.id,
      "Réparer le calendrier ancien",
    );
    assert.equal(
      await prisma.clientSavingsReconciliationResolution.count({ where: { reviewId: revised.id } }),
      1,
    );
    const repairedRule = await prisma.clientSavingsRule.findUniqueOrThrow({
      where: { id: rule.id },
    });
    assert.equal(repairedRule.completedOccurrences, 1);
    assert.equal(repairedRule.status, "PAUSED");
    assert.equal(repairedRule.nextExecutionAt.toISOString(), "2026-02-28T12:00:00.000Z");
    assert.equal((await inspection.ruleRun(run.id)).requiresReview, false);
    assert.equal((await repairs.get(revised.id)).id, ruleReceipt.id);
    assert.deepEqual(
      await prisma.ledgerTransaction.findMany({
        orderBy: { id: "asc" },
        include: { entries: { orderBy: { sequence: "asc" } } },
      }),
      ledgerBeforeRepair,
    );
    const legacyOccurrence = async (
      options: { count?: number; terminal?: boolean; post?: boolean; active?: boolean } = {},
    ) => {
      const legacyRule = await prisma.clientSavingsRule.create({
        data: {
          vaultId: legacy.vault.id,
          sourceWalletId: legacy.source.id,
          amount: 10n,
          frequency: "MONTHLY",
          nextExecutionAt: instant,
          status: options.active ? "ACTIVE" : "PAUSED",
          completedOccurrences: options.count ?? 0,
          maxOccurrences: options.terminal ? 1 : null,
          idempotencyKey: randomUUID(),
          requestHash: "c".repeat(64),
        },
      });
      const legacyRun = await prisma.clientSavingsRuleRun.create({
        data: {
          ruleId: legacyRule.id,
          scheduledAt: instant,
          status: "FAILED",
          failureCode: "RECONCILIATION_REQUIRED",
        },
      });
      if (options.post !== false)
        await ledger.postTransaction(
          savingsMovementPosting(
            { id: legacy.vault.id, wallet: legacy.savingsWallet },
            legacy.source,
            10n,
            `savings:rule:${legacyRule.id}:${instant.toISOString()}`,
            "SAVINGS_VAULT_RULE_FUND",
            "Alimentation automatique du coffre",
            false,
            instant,
          ),
          legacy.owner.id,
        );
      const proposed = await reviews.propose(
        "RULE_RUN",
        legacyRun.id,
        legacy.owner.id,
        "Examiner une ancienne occurrence",
      );
      await reviews.decide(proposed.id, f.owner.id, true, "Vérifier indépendamment la preuve");
      return { rule: legacyRule, run: legacyRun, review: proposed };
    };
    const nextInstant = new Date("2026-02-28T12:00:00Z");
    const secondRun = await prisma.clientSavingsRuleRun.create({
      data: {
        ruleId: rule.id,
        scheduledAt: nextInstant,
        status: "FAILED",
        failureCode: "RECONCILIATION_REQUIRED",
      },
    });
    await ledger.postTransaction(
      savingsMovementPosting(
        { id: legacy.vault.id, wallet: legacy.savingsWallet },
        legacy.source,
        10n,
        `savings:rule:${rule.id}:${nextInstant.toISOString()}`,
        "SAVINGS_VAULT_RULE_FUND",
        "Alimentation automatique du coffre",
        false,
        nextInstant,
      ),
      legacy.owner.id,
    );
    const secondReview = await reviews.propose(
      "RULE_RUN",
      secondRun.id,
      legacy.owner.id,
      "Réconcilier la seconde occurrence",
    );
    await reviews.decide(secondReview.id, f.owner.id, true, "Vérifier la seconde preuve");
    await repairs.execute(secondReview.id, f.owner.id, "Réparer le compteur historiquement prouvé");
    const continuedRule = await prisma.clientSavingsRule.findUniqueOrThrow({
      where: { id: rule.id },
    });
    assert.equal(continuedRule.completedOccurrences, 2);
    assert.equal(continuedRule.nextExecutionAt.toISOString(), "2026-03-31T12:00:00.000Z");
    assert.equal(continuedRule.status, "PAUSED");
    const terminal = await legacyOccurrence({ terminal: true });
    await repairs.execute(
      terminal.review.id,
      f.owner.id,
      "Clôturer la dernière occurrence prouvée",
    );
    assert.equal(
      (await prisma.clientSavingsRule.findUniqueOrThrow({ where: { id: terminal.rule.id } }))
        .status,
      "COMPLETED",
    );
    assert.equal((await inspection.ruleRun(terminal.run.id)).requiresReview, false);
    for (const options of [{ count: 1 }, { post: false }, { active: true }]) {
      const unsafe = await legacyOccurrence(options);
      await assert.rejects(
        repairs.execute(unsafe.review.id, f.owner.id, "Refuser une réparation non prouvée"),
      );
      assert.equal(
        await prisma.clientSavingsReconciliationResolution.count({
          where: { reviewId: unsafe.review.id },
        }),
        0,
      );
      assert.equal(
        (await prisma.clientSavingsRuleRun.findUniqueOrThrow({ where: { id: unsafe.run.id } }))
          .status,
        "FAILED",
      );
    }
    const stale = await legacyOccurrence();
    await prisma.clientSavingsRule.update({
      where: { id: stale.rule.id },
      data: { failureAttempts: { increment: 1 } },
    });
    await assert.rejects(
      repairs.execute(stale.review.id, f.owner.id, "Refuser une preuve devenue périmée"),
      /unchanged/,
    );
    const related = await legacyOccurrence();
    const relatedEvidence = await inspection.captureRuleRun(prisma, related.run.id);
    assert.ok(relatedEvidence.postingId);
    await ledger.postTransaction(
      {
        ...savingsMovementPosting(
          { id: legacy.vault.id, wallet: legacy.savingsWallet },
          legacy.source,
          1n,
          randomUUID(),
          "TEST_RELATED_SAVINGS",
          "Related test evidence",
          false,
          instant,
        ),
        parentId: relatedEvidence.postingId,
      },
      legacy.owner.id,
    );
    await assert.rejects(
      repairs.execute(related.review.id, f.owner.id, "Refuser la preuve avec mouvement lié"),
      /related transactions/,
    );
  }
  // Several same-owner/same-currency vaults must have independent real accounts.
  const secondInput = {
    sourceWalletId: f.source.id,
    title: "Second objectif",
    category: "voyage",
    initialContribution: "250",
    idempotencyKey: randomUUID(),
  };
  const second = await service.create(f.owner.id, secondInput);
  assert.notEqual(second.id, f.vault.id);
  assert.notEqual(second.wallet.id, f.vault.wallet.id);
  assert.notEqual(second.wallet.ledgerAccountId, f.savingsWallet.ledgerAccountId);
  assert.equal(second.wallet.currencyCode, f.vault.wallet.currencyCode);
  assert.equal((await service.create(f.owner.id, secondInput)).id, second.id);
  await assert.rejects(
    service.create(f.owner.id, { ...secondInput, initialContribution: "251" }),
    /another request/,
  );
  const beforeConcurrent = await prisma.wallet.count({ where: { ownerUserId: f.owner.id } });
  const accountsBefore = await prisma.ledgerAccount.count({ where: { ownerId: f.owner.id } });
  const sameInput = {
    ...secondInput,
    initialContribution: "10",
    title: "Concurrent",
    idempotencyKey: randomUUID(),
  };
  await Promise.allSettled([
    service.create(f.owner.id, sameInput),
    service.create(f.owner.id, sameInput),
  ]);
  const same = await service.create(f.owner.id, sameInput);
  assert.equal(
    await prisma.clientSavingsVault.count({
      where: { ownerUserId: f.owner.id, idempotencyKey: sameInput.idempotencyKey },
    }),
    1,
  );
  assert.equal(
    await prisma.wallet.count({ where: { ownerUserId: f.owner.id } }),
    beforeConcurrent + 1,
  );
  assert.equal(await prisma.ledgerTransaction.count({ where: { businessReference: same.id } }), 1);
  assert.equal(
    await prisma.ledgerAccount.count({ where: { ownerId: f.owner.id } }),
    accountsBefore + 1,
  );
  const distinctInputs = [
    {
      sourceWalletId: f.source.id,
      title: "Projet A",
      category: "urgence",
      targetAmount: "9007199254740993",
      idempotencyKey: randomUUID(),
    },
    {
      sourceWalletId: f.source.id,
      title: "Projet B",
      category: "urgence",
      idempotencyKey: randomUUID(),
    },
  ];
  const attempts = await Promise.allSettled(
    distinctInputs.map((input) => service.create(f.owner.id, input)),
  );
  for (const attempt of attempts)
    if (attempt.status === "rejected")
      assert.equal((attempt.reason as { getStatus(): number }).getStatus(), 409);
  // Deliberately replay the exact inputs after all concurrent attempts settled.
  const distinct: Awaited<ReturnType<SavingsService["create"]>>[] = [];
  for (const input of distinctInputs) distinct.push(await service.create(f.owner.id, input));
  assert.equal(distinct.length, 2);
  assert.ok(distinct[0] && distinct[1]);
  assert.notEqual(distinct[0].wallet.id, distinct[1].wallet.id);
  const reloadedVaults = await service.list(f.owner.id);
  assert.equal(
    reloadedVaults.find((vault) => vault.id === distinct[0]?.id)?.targetAmount,
    "9007199254740993",
  );
  assert.equal(reloadedVaults.find((vault) => vault.id === distinct[1]?.id)?.targetAmount, null);
  const fund = { walletId: f.source.id, amount: "300", idempotencyKey: randomUUID() };
  const first = await service.fund(f.owner.id, f.vault.id, fund);
  assert.equal(first.status, "POSTED");
  await service.setStatus(f.owner.id, f.vault.id, "PAUSED");
  const restarted = new SavingsService(
    prisma as never,
    { evaluate: () => Promise.resolve({ allowed: false }) } as never,
    ledger,
  );
  assert.deepEqual(await restarted.fund(f.owner.id, f.vault.id, fund), first);
  const independent = (await service.list(f.owner.id)).find((v) => v.id === second.id);
  assert.equal(independent?.balance, "250");
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { businessReference: f.vault.id, type: "SAVINGS_VAULT_FUND" },
    }),
    1,
  );
  await prisma.wallet.update({ where: { id: f.source.id }, data: { status: "FROZEN" } });
  assert.deepEqual(await restarted.fund(f.owner.id, f.vault.id, fund), first);
  await prisma.wallet.update({ where: { id: f.source.id }, data: { status: "ACTIVE" } });
  await assert.rejects(
    service.fund(f.owner.id, f.vault.id, { ...fund, amount: "301" }),
    /reconciliation|conflict/,
  );
  await assert.rejects(service.setStatus(f.owner.id, f.vault.id, "ARCHIVED"), /funds/);
  assert.equal(
    (await prisma.clientSavingsVault.findUniqueOrThrow({ where: { id: f.vault.id } })).status,
    "PAUSED",
  );
  assert.equal(
    (await prisma.wallet.findUniqueOrThrow({ where: { id: f.savingsWallet.id } })).status,
    "ACTIVE",
  );
  await service.setStatus(f.owner.id, f.vault.id, "ACTIVE");
  const withdrawal = { walletId: f.source.id, amount: "300", idempotencyKey: randomUUID() };
  const out = await service.withdraw(f.owner.id, f.vault.id, withdrawal);
  await service.setStatus(f.owner.id, f.vault.id, "ARCHIVED");
  const next = await service.create(f.owner.id, {
    sourceWalletId: f.source.id,
    title: "Après archivage",
    category: "urgence",
    idempotencyKey: randomUUID(),
  });
  assert.notEqual(next.wallet.id, f.vault.wallet.id);
  assert.equal(
    (await prisma.wallet.findUniqueOrThrow({ where: { id: second.wallet.id } })).status,
    "ACTIVE",
  );
  await service.fund(f.owner.id, second.id, {
    walletId: f.source.id,
    amount: "50",
    idempotencyKey: randomUUID(),
  });
  assert.equal((await service.list(f.owner.id)).find((v) => v.id === second.id)?.balance, "300");
  assert.equal(
    (await prisma.wallet.findUniqueOrThrow({ where: { id: f.savingsWallet.id } })).status,
    "CLOSED",
  );
  assert.equal(
    (
      await prisma.ledgerAccount.findUniqueOrThrow({
        where: { id: f.savingsWallet.ledgerAccountId },
      })
    ).status,
    "CLOSED",
  );
  assert.deepEqual(await restarted.withdraw(f.owner.id, f.vault.id, withdrawal), out);
  assert.deepEqual(await restarted.fund(f.owner.id, f.vault.id, fund), first);
  await assert.rejects(service.setStatus(f.owner.id, f.vault.id, "ACTIVE"), /reopened/);
  await assert.rejects(
    service.fund(f.owner.id, f.vault.id, { ...fund, idempotencyKey: randomUUID() }),
    /not active/,
  );
  const auditsBefore = await prisma.accessAudit.count({ where: { targetId: f.vault.id } });
  await service.setStatus(f.owner.id, f.vault.id, "ARCHIVED");
  assert.equal(await prisma.accessAudit.count({ where: { targetId: f.vault.id } }), auditsBefore);
  assert.equal(
    await prisma.ledgerEntry.count({ where: { accountId: f.savingsWallet.ledgerAccountId } }),
    2,
  );

  const fraction = await fixture();
  await ledger.postTransaction(
    {
      ...context,
      journalCode: "GENERAL",
      type: "TEST_FRACTION",
      precisionVersion: 2,
      idempotencyKey: randomUUID(),
      description: "Exact residual atom",
      source: "test",
      effectiveAt: new Date().toISOString(),
      entries: [
        {
          accountId: fraction.treasury.id,
          direction: "DEBIT",
          amount: "0",
          fractionalAtoms: 1,
          label: "test",
        },
        {
          accountId: fraction.savingsWallet.ledgerAccountId,
          direction: "CREDIT",
          amount: "0",
          fractionalAtoms: 1,
          label: "test",
        },
      ],
    },
    fraction.owner.id,
  );
  await assert.rejects(
    service.setStatus(fraction.owner.id, fraction.vault.id, "ARCHIVED"),
    /funds/,
  );

  const activeRule = await fixture();
  await service.createRule(activeRule.owner.id, activeRule.vault.id, {
    sourceWalletId: activeRule.source.id,
    amount: "1",
    frequency: "WEEKLY",
    firstExecutionAt: new Date(Date.now() + 86400000).toISOString(),
    idempotencyKey: randomUUID(),
  });
  await assert.rejects(
    service.setStatus(activeRule.owner.id, activeRule.vault.id, "ARCHIVED"),
    /unresolved/,
  );

  const request = await fixture();
  await prisma.clientSavingsVaultWithdrawalRequest.create({
    data: {
      vaultId: request.vault.id,
      requesterUserId: request.owner.id,
      destinationWalletId: request.source.id,
      amount: 1n,
      idempotencyKey: randomUUID(),
      requestHash: "a".repeat(64),
    },
  });
  await assert.rejects(
    service.setStatus(request.owner.id, request.vault.id, "ARCHIVED"),
    /unresolved/,
  );

  const pending = await fixture();
  await prisma.ledgerTransaction.create({
    data: {
      ...context,
      journalId: (await prisma.ledgerJournal.findUniqueOrThrow({ where: { code: "GENERAL" } })).id,
      type: "TEST_PENDING",
      status: "PREPARED",
      businessReference: pending.vault.id,
      idempotencyKey: randomUUID(),
      requestHash: "a".repeat(64),
      createdByUserId: pending.owner.id,
      description: "test",
      source: "test",
      effectiveAt: new Date(),
    },
  });
  await assert.rejects(
    service.setStatus(pending.owner.id, pending.vault.id, "ARCHIVED"),
    /unresolved/,
  );

  const failedAudit = await fixture();
  const broken = new SavingsService(
    {
      clientSavingsVault: prisma.clientSavingsVault,
      $transaction: (
        callback: (db: unknown) => Promise<unknown>,
        options: { isolationLevel: "Serializable" },
      ) =>
        prisma.$transaction(
          (db) =>
            callback({
              clientSavingsVault: db.clientSavingsVault,
              clientSavingsRule: db.clientSavingsRule,
              clientSavingsRuleRun: db.clientSavingsRuleRun,
              clientSavingsVaultWithdrawalRequest: db.clientSavingsVaultWithdrawalRequest,
              ledgerEntry: db.ledgerEntry,
              ledgerTransaction: db.ledgerTransaction,
              wallet: db.wallet,
              ledgerAccount: db.ledgerAccount,
              walletAudit: db.walletAudit,
              ledgerAudit: db.ledgerAudit,
              accessAudit: {
                create: () => {
                  throw Error("Injected audit failure");
                },
              },
            }),
          options,
        ),
    } as never,
    allowed as never,
    ledger,
  );
  await assert.rejects(
    broken.setStatus(failedAudit.owner.id, failedAudit.vault.id, "ARCHIVED"),
    /audit failure/,
  );
  assert.equal(
    (await prisma.clientSavingsVault.findUniqueOrThrow({ where: { id: failedAudit.vault.id } }))
      .status,
    "ACTIVE",
  );
  assert.equal(
    (await prisma.wallet.findUniqueOrThrow({ where: { id: failedAudit.savingsWallet.id } })).status,
    "ACTIVE",
  );
  assert.equal(
    (
      await prisma.ledgerAccount.findUniqueOrThrow({
        where: { id: failedAudit.savingsWallet.ledgerAccountId },
      })
    ).status,
    "ACTIVE",
  );
  assert.equal(
    await prisma.walletAudit.count({
      where: { walletId: failedAudit.savingsWallet.id, action: "savings.vault.archive" },
    }),
    0,
  );
  assert.equal(
    await prisma.ledgerAudit.count({
      where: { actorUserId: failedAudit.owner.id, action: "savings.account.close" },
    }),
    0,
  );

  const foreign = await fixture();
  await assert.rejects(service.setStatus(foreign.owner.id, f.vault.id, "ARCHIVED"), /not found/);
  await assert.rejects(service.fund(foreign.owner.id, f.vault.id, fund), /access was not found/);
  await prisma.wallet.update({
    where: { id: foreign.savingsWallet.id },
    data: { status: "FROZEN" },
  });
  await assert.rejects(service.setStatus(foreign.owner.id, foreign.vault.id, "ARCHIVED"), /review/);
  assert.equal(
    (await prisma.clientSavingsVault.findUniqueOrThrow({ where: { id: foreign.vault.id } })).status,
    "ACTIVE",
  );

  const pendingEntry = await fixture();
  await prisma.ledgerTransaction.create({
    data: {
      ...context,
      journalId: (await prisma.ledgerJournal.findUniqueOrThrow({ where: { code: "GENERAL" } })).id,
      type: "TEST_AMBIGUOUS_ENTRY",
      status: "FAILED",
      businessReference: pendingEntry.vault.id,
      idempotencyKey: randomUUID(),
      requestHash: "a".repeat(64),
      createdByUserId: pendingEntry.owner.id,
      description: "test",
      source: "test",
      effectiveAt: new Date(),
      entries: {
        create: {
          accountId: pendingEntry.savingsWallet.ledgerAccountId,
          direction: "CREDIT",
          amount: 1n,
          currencyCode: "XOF",
          sequence: 1,
          status: "PENDING",
          label: "Ambiguous historic entry",
        },
      },
    },
  });
  await assert.rejects(
    service.setStatus(pendingEntry.owner.id, pendingEntry.vault.id, "ARCHIVED"),
    /unresolved/,
  );

  // Each mutation must share the vault lock, not merely check its root snapshot.
  for (const kind of ["rule", "request", "participant"] as const) {
    const concurrent = await fixture();
    if (kind === "request")
      await prisma.clientSavingsVault.update({
        where: { id: concurrent.vault.id },
        data: { withdrawalPolicy: "OWNER_APPROVAL" },
      });
    const operation =
      kind === "rule"
        ? () =>
            service.createRule(concurrent.owner.id, concurrent.vault.id, {
              sourceWalletId: concurrent.source.id,
              amount: "1",
              frequency: "WEEKLY",
              firstExecutionAt: new Date(Date.now() + 86400000).toISOString(),
              idempotencyKey: randomUUID(),
            })
        : kind === "request"
          ? () =>
              service.requestWithdrawal(concurrent.owner.id, concurrent.vault.id, {
                walletId: concurrent.source.id,
                amount: "1",
                idempotencyKey: randomUUID(),
              })
          : () =>
              service.addParticipant(concurrent.owner.id, concurrent.vault.id, {
                userId: f.owner.id,
                role: "VIEWER",
              });
    await Promise.allSettled([
      operation(),
      service.setStatus(concurrent.owner.id, concurrent.vault.id, "ARCHIVED"),
    ]);
    const stored = await prisma.clientSavingsVault.findUniqueOrThrow({
      where: { id: concurrent.vault.id },
    });
    if (stored.status === "ARCHIVED") {
      assert.equal(
        await prisma.clientSavingsRule.count({ where: { vaultId: stored.id, status: "ACTIVE" } }),
        0,
      );
      assert.equal(
        await prisma.clientSavingsVaultWithdrawalRequest.count({ where: { vaultId: stored.id } }),
        0,
      );
      // A participant may have committed first; history is retained, but no later mutation is allowed.
      await assert.rejects(operation(), /not active/);
    }
  }

  const race = await fixture();
  const ambiguous = await fixture();
  const pausedRule = await prisma.clientSavingsRule.create({
    data: {
      vaultId: ambiguous.vault.id,
      sourceWalletId: ambiguous.source.id,
      amount: 1n,
      frequency: "WEEKLY",
      nextExecutionAt: new Date(),
      status: "PAUSED",
      idempotencyKey: randomUUID(),
      requestHash: "a".repeat(64),
    },
  });
  const oldRun = await prisma.clientSavingsRuleRun.create({
    data: { ruleId: pausedRule.id, scheduledAt: new Date() },
  });
  await assert.rejects(
    service.setStatus(ambiguous.owner.id, ambiguous.vault.id, "ARCHIVED"),
    /unresolved/,
  );
  await prisma.clientSavingsRuleRun.update({
    where: { id: oldRun.id },
    data: { status: "FAILED", failureCode: "RECONCILIATION_REQUIRED" },
  });
  await assert.rejects(
    service.setStatus(ambiguous.owner.id, ambiguous.vault.id, "ARCHIVED"),
    /unresolved/,
  );
  const racedInput = { walletId: race.source.id, amount: "100", idempotencyKey: randomUUID() };
  const results = await Promise.allSettled([
    service.fund(race.owner.id, race.vault.id, racedInput),
    service.setStatus(race.owner.id, race.vault.id, "ARCHIVED"),
  ]);
  assert.ok(results.some((r) => r.status === "fulfilled"));
  const final = await prisma.clientSavingsVault.findUniqueOrThrow({ where: { id: race.vault.id } });
  const movements = await prisma.ledgerTransaction.count({
    where: { businessReference: race.vault.id, type: "SAVINGS_VAULT_FUND" },
  });
  if (final.status === "ARCHIVED") assert.equal(movements, 0);
  else {
    assert.equal(movements, 1);
    await assert.rejects(service.setStatus(race.owner.id, race.vault.id, "ARCHIVED"), /funds/);
  }

  const double = await fixture();
  const doubleInput = { walletId: double.source.id, amount: "100", idempotencyKey: randomUUID() };
  await Promise.allSettled([
    service.fund(double.owner.id, double.vault.id, doubleInput),
    service.fund(double.owner.id, double.vault.id, doubleInput),
  ]);
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { businessReference: double.vault.id, type: "SAVINGS_VAULT_FUND" },
    }),
    1,
  );
  assert.equal(
    (await service.fund(double.owner.id, double.vault.id, doubleInput)).status,
    "POSTED",
  );
} finally {
  await prisma.$disconnect();
}
