import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import type { PrismaService } from "../../src/database/prisma.service.js";
import type { LedgerService } from "../../src/ledger/ledger.service.js";
import type { CreateInternalPaymentDto } from "../../src/payment/dto/payment.dto.js";
import { EXACT_LEDGER_SCALE } from "../../src/ledger/exact-ledger-precision.js";
import { ledgerBalanceAtoms, ledgerBalanceSum } from "../../src/ledger/ledger-balance.js";

interface Fixture {
  prisma: PrismaService;
  ledger: LedgerService;
  userId: string;
  fundingAccountId: string;
  suffix: string;
  payer: { id: string; ledgerAccountId: string };
  payee: { id: string; ledgerAccountId: string };
}
interface Checkpoint {
  kind: "checkpoint";
  phase: string;
  pid: number;
  result?: unknown;
  paymentCount?: number;
  postingCount?: number;
}

function start(mode: string, userId: string, input: CreateInternalPaymentDto) {
  const child = fork(fileURLToPath(new URL("./financial-crash-child.js", import.meta.url)), [], {
    execArgv: [],
    env: { ...process.env, MANSA_CRASH_COMMAND: JSON.stringify({ mode, userId, input }) },
    stdio: ["ignore", "ignore", "pipe", "ipc"],
  });
  let stderr = "";
  child.stderr?.setEncoding("utf8");
  child.stderr?.on("data", (value: string) => {
    stderr = (stderr + value).slice(-8_192);
  });
  const exited = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve) =>
    child.once("exit", (code, signal) => resolve({ code, signal })),
  );
  const checkpoint = new Promise<Checkpoint>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Crash child ${mode} timed out`)), 45_000);
    const finish = (error?: Error, value?: Checkpoint) => {
      clearTimeout(timeout);
      child.removeListener("exit", earlyExit);
      if (error) reject(error);
      else if (value) resolve(value);
    };
    const earlyExit = () => finish(new Error(`Crash child exited before checkpoint: ${stderr}`));
    child.once("exit", earlyExit);
    child.once("error", (error) => finish(error));
    child.once("message", (value: unknown) => {
      if (typeof value !== "object" || value === null || !("kind" in value))
        return finish(new Error("Invalid crash checkpoint"));
      if (value.kind !== "checkpoint") return finish(new Error(JSON.stringify(value)));
      finish(undefined, value as Checkpoint);
    });
  });
  return { child, exited, checkpoint };
}

export async function exerciseFinancialCrash(f: Fixture) {
  const { prisma, userId, payer, payee, suffix } = f;
  const context = { currencyCode: "XOF", countryCode: "ML", environment: "test" };
  await prisma.$transaction((database) =>
    f.ledger.postTransactionWithClient(
      database,
      {
        ...context,
        journalCode: "GENERAL",
        type: "PILOT_CRASH_FUNDING",
        businessReference: `crash-${suffix}`,
        idempotencyKey: `pilot-crash-funding-${suffix}`,
        description: "Isolated crash fixture funding",
        source: "p0-technical-pilot",
        effectiveAt: new Date().toISOString(),
        entries: [
          {
            accountId: f.fundingAccountId,
            direction: "DEBIT",
            amount: "20",
            label: "Pilot funding",
          },
          {
            accountId: payer.ledgerAccountId,
            direction: "CREDIT",
            amount: "20",
            label: "Crash fixture funds",
          },
        ],
      },
      userId,
    ),
  );
  const balance = async (accountId: string) => {
    const entries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    return ledgerBalanceAtoms(entries);
  };
  const pids = new Set<number>();
  for (const phase of ["before-commit", "after-commit"] as const) {
    const input: CreateInternalPaymentDto = {
      ...context,
      payerWalletId: payer.id,
      payeeWalletId: payee.id,
      amount: "5",
      description: `Real process crash ${phase}`,
      idempotencyKey: `pilot-real-crash-${phase}-${suffix}`,
    };
    const before = [await balance(payer.ledgerAccountId), await balance(payee.ledgerAccountId)];
    const keyHash = createHash("sha256").update(input.idempotencyKey).digest("hex");
    const records = () =>
      prisma.$queryRaw<
        { state: string; response_body: unknown }[]
      >`SELECT state, response_body FROM financial_idempotency_records WHERE user_id = ${userId}::uuid AND route = 'POST /v1/payments/internal' AND key_hash = ${keyHash}`;
    const process = start(phase, userId, input);
    let expected: unknown;
    let termination: { code: number | null; signal: NodeJS.Signals | null } | undefined;
    try {
      const checkpoint = await process.checkpoint;
      assert.equal(checkpoint.phase, phase);
      assert.equal(checkpoint.pid, process.child.pid);
      pids.add(checkpoint.pid);
      if (phase === "before-commit") {
        assert.equal(checkpoint.paymentCount, 1);
        assert.equal(checkpoint.postingCount, 1);
        assert.equal((await records()).length, 0);
        assert.equal(
          await prisma.payment.count({
            where: { initiatedByUserId: userId, idempotencyKey: input.idempotencyKey },
          }),
          0,
        );
        assert.deepEqual(
          [await balance(payer.ledgerAccountId), await balance(payee.ledgerAccountId)],
          before,
        );
      } else {
        const saved = await records();
        assert.equal(saved[0]?.state, "COMPLETED");
        assert.deepEqual(saved[0]?.response_body, checkpoint.result);
        expected = checkpoint.result;
      }
    } finally {
      process.child.kill("SIGKILL");
      termination = await process.exited;
    }
    assert.equal(termination.signal, "SIGKILL");
    if (phase === "before-commit") {
      assert.equal((await records()).length, 0);
      assert.equal(
        await prisma.ledgerTransaction.count({
          where: { createdByUserId: userId, idempotencyKey: `payment:${input.idempotencyKey}` },
        }),
        0,
      );
    }
    for (let replay = 0; replay < 5; replay++) {
      const restarted = start("normal", userId, input);
      try {
        const checkpoint = await restarted.checkpoint;
        assert.ok(!pids.has(checkpoint.pid));
        pids.add(checkpoint.pid);
        if (expected === undefined) expected = checkpoint.result;
        assert.deepEqual(checkpoint.result, expected);
        const exit = await restarted.exited;
        assert.equal(exit.code, 0);
        assert.equal(exit.signal, null);
      } finally {
        if (restarted.child.exitCode === null && restarted.child.signalCode === null)
          restarted.child.kill("SIGKILL");
        await restarted.exited;
      }
    }
    const payments = await prisma.payment.findMany({
      where: { initiatedByUserId: userId, idempotencyKey: input.idempotencyKey },
    });
    assert.equal(payments.length, 1);
    const payment = payments[0];
    assert.ok(payment?.ledgerTransactionId);
    assert.equal(payment.status, "COMPLETED");
    assert.equal(
      await prisma.paymentAudit.count({
        where: { paymentId: payment.id, action: "payment.internal.complete" },
      }),
      1,
    );
    assert.equal(
      await prisma.ledgerAudit.count({
        where: { transactionId: payment.ledgerTransactionId, action: "ledger.transaction.post" },
      }),
      1,
    );
    const entries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: payment.ledgerTransactionId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(entries.length, 2);
    assert.equal(ledgerBalanceAtoms(entries), 0n);
    assert.deepEqual(
      [await balance(payer.ledgerAccountId), await balance(payee.ledgerAccountId)],
      [before[0]! - 5n * EXACT_LEDGER_SCALE, before[1]! + 5n * EXACT_LEDGER_SCALE],
    );
    const saved = await records();
    assert.equal(saved.length, 1);
    assert.equal(saved[0]?.state, "COMPLETED");
    assert.deepEqual(saved[0]?.response_body, expected);
  }
}
