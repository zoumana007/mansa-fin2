import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaService } from "../../src/database/prisma.service.js";
import type { Prisma } from "../../src/generated/prisma/client.js";
import { isProtectedLedgerBalanceViolation } from "../../src/database/protected-ledger-balance.js";
import { LedgerService } from "../../src/ledger/ledger.service.js";
import { ConflictException } from "@nestjs/common";

/** SET CONSTRAINTS forces the commit check while assertion failures can still roll back. */
export async function verifyProtectedOverdraft(
  prisma: PrismaService,
  userId: string,
  accountId: string,
  otherAccountId: string,
  suffix: string,
  fractionalJournalId?: string,
) {
  const rows = await prisma.$queryRaw<
    { atoms: string }[]
  >`SELECT COALESCE(SUM((CASE WHEN direction = 'CREDIT' THEN 1 ELSE -1 END) * (amount::numeric * 10000 + fractional_atoms)), 0)::text AS atoms FROM ledger_entries WHERE account_id = ${accountId}::uuid AND status = 'POSTED'`;
  const available = BigInt(rows[0]?.atoms ?? "0");
  assert.ok(available >= 0n);
  const journal = await prisma.ledgerJournal.findUniqueOrThrow({ where: { code: "GENERAL" } });
  await assert.rejects(
    prisma.$transaction(async (database) => {
      const transaction = await database.ledgerTransaction.create({
        data: {
          journalId: fractionalJournalId ?? journal.id,
          precisionVersion: fractionalJournalId === undefined ? 1 : 2,
          type: "PILOT_NEGATIVE_PROBE",
          status: "PREPARED",
          idempotencyKey: `pilot-negative-${suffix}`,
          requestHash: "a".repeat(64),
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
          description: "Rolled-back protected balance probe",
          source: "p0-technical-pilot",
          createdByUserId: userId,
          effectiveAt: new Date(),
        },
      });
      const amount =
        fractionalJournalId === undefined ? available / 10000n + 1n : (available + 1n) / 10000n;
      const fractionalAtoms =
        fractionalJournalId === undefined ? 0 : Number((available + 1n) % 10000n);
      await database.ledgerEntry.createMany({
        data: [
          {
            transactionId: transaction.id,
            accountId,
            direction: "DEBIT",
            amount,
            fractionalAtoms,
            currencyCode: "XOF",
            sequence: 1,
            label: "Overdraw probe",
          },
          {
            transactionId: transaction.id,
            accountId: otherAccountId,
            direction: "CREDIT",
            amount,
            fractionalAtoms,
            currencyCode: "XOF",
            sequence: 2,
            label: "Balanced counterentry",
          },
        ],
      });
      await database.ledgerEntry.updateMany({
        where: { transactionId: transaction.id },
        data: { status: "POSTED" },
      });
      await database.ledgerTransaction.update({
        where: { id: transaction.id },
        data: { status: "POSTED", postedAt: new Date() },
      });
      await database.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      assert.fail("PostgreSQL accepted a negative protected account balance");
    }),
    isProtectedLedgerBalanceViolation,
  );
}

export async function verifyFinancialInvariants(
  prisma: PrismaService,
  userId: string,
  accounts: readonly string[],
  suffix: string,
) {
  const journal = await prisma.ledgerJournal.create({
    data: {
      code: `P2_CHECK_${suffix}`,
      name: "Isolated exact constraint probes",
      fractionalPostingEnabled: true,
    },
  });
  const draft = (database: Prisma.TransactionClient, label: string, precisionVersion = 1) =>
    database.ledgerTransaction.create({
      data: {
        journalId: journal.id,
        type: "PILOT_CONSTRAINT_PROBE",
        status: "PREPARED",
        idempotencyKey: `pilot-probe-${label}-${suffix}`,
        requestHash: "a".repeat(64),
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
        description: "Rolled-back PostgreSQL constraint probe",
        source: "p0-technical-pilot",
        createdByUserId: userId,
        effectiveAt: new Date(),
        precisionVersion,
      },
    });
  const [debitAccount, creditAccount] = accounts;
  assert.ok(debitAccount && creditAccount);
  await verifyProtectedOverdraft(prisma, userId, debitAccount, creditAccount, suffix);
  await verifyProtectedOverdraft(
    prisma,
    userId,
    debitAccount,
    creditAccount,
    "fraction-" + suffix,
    journal.id,
  );
  const float = await prisma.cashAgentFloatAccount.findFirstOrThrow({
    where: { currencyCode: "XOF", cashAgent: { environment: "test" } },
  });
  await verifyProtectedOverdraft(
    prisma,
    userId,
    float.ledgerAccountId,
    creditAccount,
    "float-" + suffix,
  );
  await assert.rejects(
    prisma.$transaction(async (database) => {
      const transaction = await draft(database, "zero");
      await database.ledgerEntry.create({
        data: {
          transactionId: transaction.id,
          accountId: debitAccount,
          direction: "DEBIT",
          amount: 0n,
          currencyCode: "XOF",
          sequence: 1,
          label: "Zero must fail",
        },
      });
    }),
    /ledger_entries_amount_positive/,
  );
  for (const kind of ["unbalanced", "fractional", "context", "orphan"] as const) {
    await assert.rejects(
      prisma.$transaction(async (database) => {
        const transaction = await draft(database, kind, kind === "fractional" ? 2 : 1);
        await database.ledgerEntry.createMany({
          data: [
            {
              transactionId: transaction.id,
              accountId: debitAccount,
              direction: "DEBIT",
              amount: kind === "fractional" ? 0n : 10n,
              fractionalAtoms: kind === "fractional" ? 1 : 0,
              currencyCode: kind === "context" ? "EUR" : "XOF",
              sequence: 1,
              label: "Probe debit",
            },
            {
              transactionId: transaction.id,
              accountId: creditAccount,
              direction: "CREDIT",
              amount: kind === "fractional" ? 0n : kind === "unbalanced" ? 9n : 10n,
              fractionalAtoms: kind === "fractional" ? 2 : 0,
              currencyCode: "XOF",
              sequence: 2,
              label: "Probe credit",
            },
          ],
        });
        await database.ledgerEntry.updateMany({
          where: { transactionId: transaction.id },
          data: { status: "POSTED" },
        });
        if (kind !== "orphan")
          await database.ledgerTransaction.update({
            where: { id: transaction.id },
            data: { status: "POSTED", postedAt: new Date() },
          });
      }),
      kind === "orphan"
        ? /requires a valid posted parent/
        : /not balanced or contains invalid entries/,
    );
  }
  assert.equal(await prisma.ledgerTransaction.count({ where: { journalId: journal.id } }), 0);
  const posted = await prisma.ledgerTransaction.findFirstOrThrow({
    where: { status: "POSTED", createdByUserId: userId },
    select: { id: true },
  });
  await assert.rejects(
    prisma.ledgerEntry.create({
      data: {
        id: randomUUID(),
        transactionId: posted.id,
        accountId: creditAccount,
        direction: "CREDIT",
        amount: 1n,
        currencyCode: "XOF",
        sequence: 999,
        label: "Cannot append to posted history",
      },
    }),
    /entry set is immutable/,
  );

  const ledger = new LedgerService(prisma);
  const before = await ledger.getBalance(debitAccount);
  const available = BigInt(before.balance);
  assert.ok(available > 0n);
  const racePrefix = `pilot-db-guard-${suffix}-`;
  const race = await Promise.allSettled(
    Array.from({ length: 100 }, (_, index) =>
      ledger.postTransaction(
        {
          journalCode: "GENERAL",
          type: "PILOT_DB_GUARD_RACE",
          idempotencyKey: racePrefix + index,
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
          description: "Direct ledger guard race",
          source: "p0-technical-pilot",
          effectiveAt: new Date().toISOString(),
          entries: [
            {
              accountId: debitAccount,
              direction: "DEBIT",
              amount: available.toString(),
              label: "Spend entire available balance",
            },
            {
              accountId: creditAccount,
              direction: "CREDIT",
              amount: available.toString(),
              label: "Balanced counterentry",
            },
          ],
        },
        userId,
      ),
    ),
  );
  assert.equal(race.filter((result) => result.status === "fulfilled").length, 1);
  for (const result of race)
    if (result.status === "rejected")
      assert.ok(result.reason instanceof ConflictException, String(result.reason));
  assert.equal((await ledger.getBalance(debitAccount)).exactBalance.numerator, "0");
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { createdByUserId: userId, idempotencyKey: { startsWith: racePrefix } },
    }),
    1,
  );
  await verifyReadCommittedBalanceRace(prisma, userId, debitAccount, creditAccount, suffix);

  // Technical accounts may be negative. Attaching that account to a customer
  // afterwards must not bypass the protected-account commit constraint.
  const technical = await Promise.all(
    ["credit", "debit"].map((normal, index) =>
      prisma.ledgerAccount.create({
        data: {
          publicReference: `led_guard_technical_${index}_${suffix}`,
          ownerType: "TECHNICAL",
          ownerId: "PILOT",
          type: index === 0 ? "LIABILITY" : "ASSET",
          normalBalance: normal === "credit" ? "CREDIT" : "DEBIT",
          currencyCode: "XOF",
          countryCode: "ML",
          environment: "test",
        },
      }),
    ),
  );
  const liability = technical[0];
  const asset = technical[1];
  assert.ok(liability && asset);
  await ledger.postTransaction(
    {
      journalCode: "GENERAL",
      type: "PILOT_TECHNICAL_NEGATIVE",
      idempotencyKey: `pilot-technical-negative-${suffix}`,
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      description: "Technical negative positions are allowed",
      source: "p0-technical-pilot",
      effectiveAt: new Date().toISOString(),
      entries: [
        { accountId: liability.id, direction: "DEBIT", amount: "1", label: "Technical debit" },
        { accountId: asset.id, direction: "CREDIT", amount: "1", label: "Technical credit" },
      ],
    },
    userId,
  );
  assert.equal((await ledger.getBalance(liability.id)).balance, "-1");
  await assert.rejects(
    prisma.wallet.create({
      data: {
        publicReference: `wal_guard_attachment_${suffix}`,
        ownerType: "USER",
        ownerId: userId,
        ownerUserId: userId,
        type: "SECONDARY",
        status: "ACTIVE",
        ledgerAccountId: liability.id,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "test",
      },
    }),
    isProtectedLedgerBalanceViolation,
  );
  const newAgentOwner = await prisma.user.create({
    data: { email: `guard.${suffix}@pilot.mansa.invalid`, status: "ACTIVE" },
  });
  const newAgent = await prisma.cashAgent.create({
    data: {
      publicReference: `agt_guard_${suffix}`,
      ownerUserId: newAgentOwner.id,
      status: "ACTIVE",
      countryCode: "ML",
      environment: "test",
    },
  });
  await assert.rejects(
    prisma.cashAgentFloatAccount.create({
      data: { cashAgentId: newAgent.id, ledgerAccountId: liability.id, currencyCode: "XOF" },
    }),
    isProtectedLedgerBalanceViolation,
  );
  await assert.rejects(
    prisma.ledgerAccount.update({ where: { id: debitAccount }, data: { normalBalance: "DEBIT" } }),
    /protected ledger accounts must be credit liabilities/,
  );

  const violations = await prisma.$queryRaw<{ id: string }[]>`
    SELECT t.id FROM ledger_transactions t
    LEFT JOIN ledger_entries e ON e.transaction_id = t.id
    LEFT JOIN ledger_accounts a ON a.id = e.account_id
    WHERE t.status = 'POSTED'
    GROUP BY t.id
    HAVING COUNT(e.id) < 2
      OR COALESCE(SUM(CASE WHEN e.direction = 'DEBIT' THEN 1 ELSE -1 END * (e.amount::numeric * 10000 + e.fractional_atoms)), 0) <> 0
      OR COUNT(*) FILTER (WHERE e.status <> 'POSTED' OR e.currency_code <> t.currency_code
        OR a.currency_code <> t.currency_code OR a.country_code <> t.country_code OR a.environment <> t.environment) > 0
  `;
  assert.deepEqual(violations, []);
  const pending = await prisma.$queryRaw<
    { count: number }[]
  >`SELECT COUNT(*)::int AS count FROM financial_idempotency_records WHERE state <> 'COMPLETED'`;
  assert.equal(pending[0]?.count, 0);
  const routes = await prisma.$queryRaw<
    { route: string }[]
  >`SELECT DISTINCT route FROM financial_idempotency_records`;
  const expected = [
    "POST /v1/payments/internal",
    "POST /v1/payments/qr",
    "POST /v1/transfers/mansa",
    "POST /v1/transfers/payment-requests/:publicReference/accept",
    "POST /v1/tontines/contributions/:contributionReference/initiate",
    "POST /v1/tontines/contributions/:contributionReference/settle",
    "POST /v1/savings/:vaultId/fund",
    "POST /v1/savings/:vaultId/withdraw",
    "POST /v1/agent/deposits",
    "POST /v1/agent/withdrawals",
    "POST /v1/transfers/expense-shares/:publicReference/send/:participantId",
  ];
  for (const route of expected)
    assert.ok(
      routes.some((row) => row.route === route),
      route,
    );
}

/** Prove the native check without a caller-side balance read or Serializable isolation. */
export async function verifyReadCommittedBalanceRace(
  prisma: PrismaService,
  userId: string,
  accountId: string,
  otherAccountId: string,
  suffix: string,
) {
  const ledger = new LedgerService(prisma);
  assert.ok(BigInt((await ledger.getBalance(otherAccountId)).balance) >= 10n);
  await ledger.postTransaction(
    {
      journalCode: "GENERAL",
      type: "PILOT_RC_FUNDING",
      idempotencyKey: `pilot-rc-funding-${suffix}`,
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      description: "Restore fixture funds for RC race",
      source: "p0-technical-pilot",
      effectiveAt: new Date().toISOString(),
      entries: [
        { accountId: otherAccountId, direction: "DEBIT", amount: "10", label: "Fixture debit" },
        { accountId, direction: "CREDIT", amount: "10", label: "Fixture credit" },
      ],
    },
    userId,
  );
  const before = BigInt((await ledger.getBalance(accountId)).balance);
  const prefix = `pilot-rc-guard-${suffix}-`;
  const results = await Promise.allSettled(
    Array.from({ length: 100 }, (_, index) =>
      prisma.$transaction(
        (database) =>
          ledger.postTransactionWithClient(
            database,
            {
              journalCode: "GENERAL",
              type: "PILOT_RC_GUARD_RACE",
              idempotencyKey: prefix + index,
              currencyCode: "XOF",
              countryCode: "ML",
              environment: "test",
              description: "Native read committed guard race",
              source: "p0-technical-pilot",
              effectiveAt: new Date().toISOString(),
              entries: [
                {
                  accountId,
                  direction: "DEBIT",
                  amount: before.toString(),
                  label: "Spend fixture balance",
                },
                {
                  accountId: otherAccountId,
                  direction: "CREDIT",
                  amount: before.toString(),
                  label: "Balanced counterentry",
                },
              ],
            },
            userId,
          ),
        { isolationLevel: "ReadCommitted", maxWait: 30_000, timeout: 15_000 },
      ),
    ),
  );
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  for (const result of results)
    if (result.status === "rejected")
      assert.ok(isProtectedLedgerBalanceViolation(result.reason), String(result.reason));
  assert.equal((await ledger.getBalance(accountId)).exactBalance.numerator, "0");
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { createdByUserId: userId, idempotencyKey: { startsWith: prefix } },
    }),
    1,
  );
}
