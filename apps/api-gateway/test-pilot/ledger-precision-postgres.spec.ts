import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { ConfigService } from "@nestjs/config";
import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Environment } from "../src/config/environment.js";
import { PrismaService } from "../src/database/prisma.service.js";
import { LedgerService, type LedgerPostingInput } from "../src/ledger/ledger.service.js";
import { exactMinorAmount } from "../src/ledger/exact-minor-amount.js";
import { WalletService } from "../src/wallet/wallet.service.js";
import { PaymentService } from "../src/payment/payment.service.js";
import { NotificationService } from "../src/notification/notification.service.js";

void test(
  "gated Ledger precision persists fractions, carries, replay, rollback and immutable history",
  {
    skip: process.env.RUN_TONTINE_PRISMA_INTEGRATION !== "1",
  },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL ?? "");
    assert.equal(url.protocol, "postgresql:");
    assert.equal(url.hostname, "localhost");
    assert.equal(url.pathname, "/postgres");
    assert.match(url.searchParams.get("host") ?? "", /\/mansa-tontine-pg-[A-Za-z0-9]+$/);
    const prisma = new PrismaService(
      new ConfigService<Environment, true>({ DATABASE_URL: url.toString() }),
    );
    t.after(async () => {
      await prisma.$disconnect();
    });
    const actor = await prisma.user.create({ data: { email: "precision@isolated.mansa.invalid" } });
    const outsider = await prisma.user.create({
      data: { email: "precision-outsider@isolated.mansa.invalid" },
    });
    const ledger = new LedgerService(prisma);
    const wallets = new WalletService(prisma);
    const journal = await prisma.ledgerJournal.create({
      data: { code: "EXACT_TEST", name: "Isolated precision test" },
    });
    assert.equal(journal.fractionalPostingEnabled, false);
    const accounts = await Promise.all(
      ["source", "alice", "bob"].map((suffix) =>
        prisma.ledgerAccount.create({
          data: {
            publicReference: `precision_${suffix}`,
            ownerType: "USER",
            ownerId: actor.id,
            type: "LIABILITY",
            normalBalance: "CREDIT",
            currencyCode: "XOF",
            countryCode: "ML",
            environment: "SANDBOX",
          },
        }),
      ),
    );
    const [source, alice, bob] = accounts;
    assert.ok(source && alice && bob);
    const wallet = await prisma.wallet.create({
      data: {
        publicReference: "precision_wallet",
        ownerType: "USER",
        ownerId: actor.id,
        ownerUserId: actor.id,
        type: "MAIN",
        status: "ACTIVE",
        verificationLevel: "VERIFIED",
        ledgerAccountId: alice.id,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "SANDBOX",
      },
    });
    const input: LedgerPostingInput = {
      journalCode: journal.code,
      precisionVersion: 2,
      countryCode: "ML",
      currencyCode: "XOF",
      environment: "SANDBOX",
      source: "ISOLATED_TEST",
      effectiveAt: "2026-01-01T00:00:00.000Z",
      description: "Exact synthetic posting",
      type: "EXACT_TEST",
      idempotencyKey: "exact-posting-first",
      entries: [
        { accountId: source.id, direction: "DEBIT", amount: "101", label: "Synthetic debit" },
        {
          accountId: alice.id,
          direction: "CREDIT",
          amount: "50",
          fractionalAtoms: 5000,
          label: "Exact first half",
        },
        {
          accountId: bob.id,
          direction: "CREDIT",
          amount: "50",
          fractionalAtoms: 5000,
          label: "Exact second half",
        },
      ],
    };
    const count = () => prisma.ledgerTransaction.count({ where: { journalId: journal.id } });
    await assert.rejects(ledger.postTransaction(input, actor.id), /not enabled/);
    assert.equal(await count(), 0);
    await prisma.ledgerJournal.update({
      where: { id: journal.id },
      data: { fractionalPostingEnabled: true },
    });
    const first = await ledger.postTransaction(input, actor.id);
    assert.ok(first);
    assert.equal(first.precisionVersion, 2);
    assert.deepEqual(
      first.entries.map((row) => row.exactAmount),
      [exactMinorAmount(101n), exactMinorAmount(101n, 2n), exactMinorAmount(101n, 2n)],
    );
    assert.equal((await ledger.postTransaction(input, actor.id)).id, first.id);
    const different = {
      ...input,
      entries: input.entries.map((row, i) => ({
        ...row,
        ...(i === 1 ? { fractionalAtoms: 4000 } : i === 2 ? { fractionalAtoms: 6000 } : {}),
      })),
    };
    await assert.rejects(ledger.postTransaction(different, actor.id), /another request/);
    assert.equal(await count(), 1);
    assert.equal(await prisma.ledgerAudit.count({ where: { transactionId: first.id } }), 1);
    assert.deepEqual((await ledger.getBalance(alice.id)).exactBalance, exactMinorAmount(101n, 2n));
    assert.deepEqual(
      (await wallets.getSelfBalance(wallet.id, actor.id)).exactAccountingBalance,
      exactMinorAmount(101n, 2n),
    );
    assert.equal((await wallets.getSelfBalance(wallet.id, actor.id)).availableBalance, "50");
    await assert.rejects(wallets.getSelfBalance(wallet.id, outsider.id), /not found/);
    const [history] = await wallets.getSelfHistory(wallet.id, actor.id);
    assert.ok(history);
    assert.deepEqual(history.exactAmount, exactMinorAmount(101n, 2n));
    assert.deepEqual(history.exactAccountingBalanceBefore, exactMinorAmount(0n));
    assert.deepEqual(history.exactAccountingBalanceAfter, exactMinorAmount(101n, 2n));
    await prisma.userTransactionNote.create({
      data: { ownerUserId: actor.id, transactionId: first.id, body: "exact-search-proof" },
    });
    const annotated = await wallets.searchSelfAnnotations(wallet.id, actor.id, {
      query: "exact-search-proof",
      limit: 25,
    });
    assert.equal(annotated.items.length, 1);
    assert.deepEqual(annotated.items[0]?.exactAmount, exactMinorAmount(101n, 2n));
    await assert.rejects(
      wallets.searchSelfAnnotations(wallet.id, outsider.id, { query: "exact-search-proof" }),
      /not found/,
    );

    await ledger.postTransaction({ ...input, idempotencyKey: "exact-posting-second" }, actor.id);
    assert.equal((await ledger.getBalance(alice.id)).balance, "101");
    assert.deepEqual((await ledger.getBalance(alice.id)).exactBalance, exactMinorAmount(101n));
    // Ordinary integral rails can spend a whole unit without changing its unit or erasing a remainder.
    const spend: LedgerPostingInput = {
      ...input,
      precisionVersion: 1,
      idempotencyKey: "exact-integral-debit",
      entries: [
        { accountId: alice.id, direction: "DEBIT", amount: "100", label: "Whole unit debit" },
        { accountId: source.id, direction: "CREDIT", amount: "100", label: "Whole unit credit" },
      ],
    };
    await ledger.postTransaction(spend, actor.id);
    assert.deepEqual((await ledger.getBalance(alice.id)).exactBalance, exactMinorAmount(1n));
    const half: LedgerPostingInput = {
      ...input,
      idempotencyKey: "exact-subunit-credit",
      entries: [
        {
          accountId: source.id,
          direction: "DEBIT",
          amount: "0",
          fractionalAtoms: 5000,
          label: "Half unit debit",
        },
        {
          accountId: alice.id,
          direction: "CREDIT",
          amount: "0",
          fractionalAtoms: 5000,
          label: "Half unit credit",
        },
      ],
    };
    await ledger.postTransaction(half, actor.id);
    assert.deepEqual((await ledger.getBalance(alice.id)).exactBalance, exactMinorAmount(3n, 2n));
    assert.equal((await ledger.getBalance(alice.id)).balance, "1");
    const beforeRollback = await count();
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await ledger.postTransactionWithClient(
          tx,
          { ...half, idempotencyKey: "exact-rollback-test" },
          actor.id,
        );
        throw new Error("synthetic business failure");
      }),
      /synthetic business failure/,
    );
    assert.equal(await count(), beforeRollback);
    assert.deepEqual((await ledger.getBalance(alice.id)).exactBalance, exactMinorAmount(3n, 2n));

    const concurrent = { ...half, idempotencyKey: "exact-concurrent-replay" };
    const results = await Promise.allSettled([
      ledger.postTransaction(concurrent, actor.id),
      ledger.postTransaction(concurrent, actor.id),
    ]);
    assert.ok(results.some((row) => row.status === "fulfilled"));
    for (const row of results)
      if (row.status === "rejected") assert.ok(row.reason instanceof ConflictException);
    const replay = await ledger.postTransaction(concurrent, actor.id);
    assert.equal(
      await prisma.ledgerTransaction.count({
        where: { journalId: journal.id, idempotencyKey: concurrent.idempotencyKey },
      }),
      1,
    );
    assert.equal(await prisma.ledgerAudit.count({ where: { transactionId: replay.id } }), 1);
    assert.deepEqual((await ledger.getBalance(alice.id)).exactBalance, exactMinorAmount(2n));

    // Bypass service validation to prove that SQL independently protects the persisted journal.
    const rawPost = (data: LedgerPostingInput) =>
      prisma.$transaction(async (tx) => {
        const created = await tx.ledgerTransaction.create({
          data: {
            journalId: journal.id,
            precisionVersion: data.precisionVersion ?? 1,
            type: data.type,
            idempotencyKey: randomUUID(),
            requestHash: "a".repeat(64),
            createdByUserId: actor.id,
            countryCode: data.countryCode,
            currencyCode: data.currencyCode,
            environment: data.environment,
            description: data.description,
            source: data.source,
            effectiveAt: new Date(data.effectiveAt),
            status: "PREPARED",
            entries: {
              create: data.entries.map((row, index) => ({
                accountId: row.accountId,
                direction: row.direction,
                amount: BigInt(row.amount),
                fractionalAtoms: row.fractionalAtoms ?? 0,
                label: row.label,
                sequence: index + 1,
                status: "POSTED",
                currencyCode: data.currencyCode,
              })),
            },
          },
        });
        return tx.ledgerTransaction.update({
          where: { id: created.id },
          data: { status: "POSTED" },
        });
      });
    await assert.rejects(
      rawPost({ ...input, precisionVersion: 1 }),
      /not balanced|invalid entries/,
    );
    await assert.rejects(
      rawPost({
        ...input,
        entries: input.entries.map((row, i) => (i === 1 ? { ...row, fractionalAtoms: 4999 } : row)),
      }),
      /not balanced/,
    );
    await assert.rejects(
      rawPost({
        ...input,
        entries: input.entries.map((row, i) =>
          i === 1 ? { ...row, fractionalAtoms: 10000 } : row,
        ),
      }),
      /ledger_entries_fraction_valid/,
    );
    await assert.rejects(rawPost({ ...input, environment: "PRODUCTION" }), /invalid entries/);
    const postedEntry = await prisma.ledgerEntry.findFirstOrThrow({
      where: { transactionId: first.id },
    });
    await assert.rejects(
      prisma.ledgerEntry.update({ where: { id: postedEntry.id }, data: { fractionalAtoms: 1 } }),
      /immutable/,
    );
    await assert.rejects(prisma.ledgerEntry.delete({ where: { id: postedEntry.id } }), /immutable/);
    await assert.rejects(
      prisma.ledgerTransaction.update({ where: { id: first.id }, data: { precisionVersion: 1 } }),
      /immutable/,
    );
    await assert.rejects(
      prisma.ledgerEntry.create({
        data: {
          transactionId: first.id,
          accountId: alice.id,
          amount: 1n,
          direction: "CREDIT",
          currencyCode: "XOF",
          sequence: 99,
          label: "Forbidden append",
        },
      }),
      /immutable/,
    );
    const prepared = await prisma.ledgerTransaction.create({
      data: {
        journalId: journal.id,
        precisionVersion: 2,
        type: "EXACT_TEST",
        idempotencyKey: randomUUID(),
        requestHash: "b".repeat(64),
        createdByUserId: actor.id,
        countryCode: "ML",
        currencyCode: "XOF",
        environment: "SANDBOX",
        description: "Deferred integrity test",
        source: "ISOLATED_TEST",
        effectiveAt: new Date(),
        status: "PREPARED",
      },
    });
    await assert.rejects(
      prisma.ledgerEntry.create({
        data: {
          transactionId: prepared.id,
          accountId: alice.id,
          amount: 0n,
          fractionalAtoms: 5000,
          direction: "CREDIT",
          currencyCode: "XOF",
          sequence: 1,
          label: "Orphan posted entry",
          status: "POSTED",
        },
      }),
      /valid posted parent/,
    );
    assert.equal(await prisma.ledgerEntry.count({ where: { transactionId: prepared.id } }), 0);
    const largeAccount = await prisma.ledgerAccount.create({
      data: {
        publicReference: "precision_large",
        ownerType: "MANSA",
        type: "LIABILITY",
        normalBalance: "CREDIT",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "SANDBOX",
      },
    });
    const large: LedgerPostingInput = {
      ...input,
      idempotencyKey: "exact-large-posting",
      entries: [
        {
          accountId: source.id,
          direction: "DEBIT",
          amount: "9223372036854775807",
          fractionalAtoms: 9999,
          label: "Large exact debit",
        },
        {
          accountId: largeAccount.id,
          direction: "CREDIT",
          amount: "9223372036854775807",
          fractionalAtoms: 9999,
          label: "Large exact credit",
        },
      ],
    };
    await ledger.postTransaction(large, actor.id);
    const largeExpected = exactMinorAmount(9223372036854775807n * 10000n + 9999n, 10000n);
    assert.deepEqual((await ledger.getBalance(largeAccount.id)).exactBalance, largeExpected);
    await ledger.postTransaction({ ...large, idempotencyKey: "exact-large-second" }, actor.id);
    assert.deepEqual(
      (await ledger.getBalance(largeAccount.id)).exactBalance,
      exactMinorAmount(2n * (9223372036854775807n * 10000n + 9999n), 10000n),
    );
    // Real business payment: accumulated sub-unit credits must become spendable
    // exactly once, without enabling fractional payments on the ordinary rail.
    const carriedAccount = await prisma.ledgerAccount.create({
      data: {
        publicReference: "precision_carried",
        ownerType: "USER",
        ownerId: actor.id,
        type: "LIABILITY",
        normalBalance: "CREDIT",
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "SANDBOX",
      },
    });
    const carriedWallet = await prisma.wallet.create({
      data: {
        publicReference: "precision_carried_wallet",
        ownerType: "USER",
        ownerId: actor.id,
        ownerUserId: actor.id,
        type: "SECONDARY",
        status: "ACTIVE",
        verificationLevel: "VERIFIED",
        ledgerAccountId: carriedAccount.id,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "SANDBOX",
      },
    });
    const receiverWallet = await prisma.wallet.create({
      data: {
        publicReference: "precision_receiver_wallet",
        ownerType: "USER",
        ownerId: outsider.id,
        ownerUserId: outsider.id,
        type: "MAIN",
        status: "ACTIVE",
        verificationLevel: "VERIFIED",
        ledgerAccountId: bob.id,
        currencyCode: "XOF",
        countryCode: "ML",
        environment: "SANDBOX",
      },
    });
    const payments = new PaymentService(
      prisma,
      ledger,
      new ConfigService<Environment, true>({ DATABASE_URL: url.toString() }),
      new NotificationService(prisma),
    );
    const creditHalf = (idempotencyKey: string) =>
      ledger.postTransaction(
        {
          ...half,
          idempotencyKey,
          entries: half.entries.map((row) =>
            row.direction === "CREDIT" ? { ...row, accountId: carriedAccount.id } : row,
          ),
        },
        actor.id,
      );
    await creditHalf("carried-credit-first");
    await creditHalf("carried-credit-second");
    const paymentInput = {
      payerWalletId: carriedWallet.id,
      payeeWalletId: receiverWallet.id,
      amount: "1",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "SANDBOX",
      description: "Spend accumulated fractions",
      idempotencyKey: "carried-payment-first",
    };
    const payment = await payments.createInternal(paymentInput, actor.id);
    assert.equal(payment.status, "COMPLETED");
    assert.equal((await payments.createInternal(paymentInput, actor.id)).id, payment.id);
    assert.deepEqual(
      (await ledger.getBalance(carriedAccount.id)).exactBalance,
      exactMinorAmount(0n),
    );
    await creditHalf("carried-credit-third");
    await assert.rejects(
      payments.createInternal(
        { ...paymentInput, idempotencyKey: "carried-insufficient" },
        actor.id,
      ),
      /Insufficient available balance/,
    );
    assert.equal(
      await prisma.payment.count({
        where: { idempotencyKey: "carried-insufficient", initiatedByUserId: actor.id },
      }),
      0,
    );
    assert.deepEqual(
      (await ledger.getBalance(carriedAccount.id)).exactBalance,
      exactMinorAmount(1n, 2n),
    );
    await creditHalf("carried-credit-fourth");
    const spends = await Promise.allSettled([
      payments.createInternal(
        { ...paymentInput, idempotencyKey: "carried-concurrent-a" },
        actor.id,
      ),
      payments.createInternal(
        { ...paymentInput, idempotencyKey: "carried-concurrent-b" },
        actor.id,
      ),
    ]);
    assert.equal(spends.filter((row) => row.status === "fulfilled").length, 1);
    for (const row of spends)
      if (row.status === "rejected")
        assert.ok(
          row.reason instanceof ConflictException || row.reason instanceof BadRequestException,
        );
    assert.deepEqual(
      (await ledger.getBalance(carriedAccount.id)).exactBalance,
      exactMinorAmount(0n),
    );
    assert.equal(
      await prisma.payment.count({
        where: { payerWalletId: carriedWallet.id, status: "COMPLETED" },
      }),
      2,
    );
    await prisma.ledgerJournal.update({
      where: { id: journal.id },
      data: { fractionalPostingEnabled: false },
    });
    await assert.rejects(rawPost(input), /not enabled/);
    assert.equal((await ledger.postTransaction(input, actor.id)).id, first.id);
    assert.deepEqual((await ledger.getBalance(alice.id)).exactBalance, exactMinorAmount(2n));
    assert.ok(
      (await ledger.getAccountEntries(alice.id)).some(
        (row) => row.exactAmount.numerator === "1" && row.exactAmount.denominator === "2",
      ),
    );
  },
);
