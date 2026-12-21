import "reflect-metadata";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { ConfigService } from "@nestjs/config";
import type { Environment } from "../../src/config/environment.js";
import { PrismaService } from "../../src/database/prisma.service.js";
import type { Prisma } from "../../src/generated/prisma/client.js";
import { LedgerService } from "../../src/ledger/ledger.service.js";
import { PaymentService } from "../../src/payment/payment.service.js";
import type { CreateInternalPaymentDto } from "../../src/payment/dto/payment.dto.js";

interface Command {
  mode: "before-commit" | "after-commit" | "normal";
  userId: string;
  input: CreateInternalPaymentDto;
}

async function send(message: object) {
  await new Promise<void>((resolve, reject) => {
    if (!process.send) return reject(new Error("Crash child requires IPC"));
    process.send(message, undefined, undefined, (error: Error | null) =>
      error ? reject(error) : resolve(),
    );
  });
}
function holdUntilKilled(): Promise<never> {
  return new Promise(() => {
    setInterval(() => {}, 1_000);
  });
}

async function main() {
  assert.equal(process.env.PILOT_ENVIRONMENT, "test");
  const url = new URL(process.env.DATABASE_URL ?? "");
  assert.equal(url.pathname, "/mansa_pilot");
  assert.ok(["localhost", "127.0.0.1"].includes(url.hostname));
  assert.ok(["5432", "55432"].includes(url.port));
  const command = JSON.parse(process.env.MANSA_CRASH_COMMAND ?? "null") as Command;
  assert.ok(command && ["before-commit", "after-commit", "normal"].includes(command.mode));
  assert.equal(command.input.environment, "test");
  const config = new ConfigService<Environment, true>({ DATABASE_URL: url.toString() });
  const prisma = new PrismaService(config);
  try {
    // Test-only transaction boundary: all writes still execute the production
    // PaymentService and LedgerService using the real supplied Prisma client.
    const facade = {
      $transaction: <T>(
        run: (database: Prisma.TransactionClient) => Promise<T>,
        options: {
          isolationLevel?: "Serializable" | "ReadCommitted";
          timeout?: number;
          maxWait?: number;
        },
      ) =>
        prisma.$transaction(async (database) => {
          const result = await run(database);
          if (command.mode === "before-commit") {
            const paymentCount = await database.payment.count({
              where: {
                initiatedByUserId: command.userId,
                idempotencyKey: command.input.idempotencyKey,
              },
            });
            const postingCount = await database.ledgerTransaction.count({
              where: {
                createdByUserId: command.userId,
                idempotencyKey: `payment:${command.input.idempotencyKey}`,
                status: "POSTED",
              },
            });
            const keyHash = createHash("sha256").update(command.input.idempotencyKey).digest("hex");
            const rows = await database.$queryRaw<
              { state: string }[]
            >`SELECT state FROM financial_idempotency_records WHERE user_id = ${command.userId}::uuid AND route = 'POST /v1/payments/internal' AND key_hash = ${keyHash}`;
            assert.equal(paymentCount, 1);
            assert.equal(postingCount, 1);
            assert.equal(rows[0]?.state, "COMPLETED");
            await send({
              kind: "checkpoint",
              phase: command.mode,
              pid: process.pid,
              paymentCount,
              postingCount,
            });
            return holdUntilKilled();
          }
          return result;
        }, options),
    };
    const payments = new PaymentService(
      facade as unknown as PrismaService,
      new LedgerService(prisma),
      config,
      {} as never,
    );
    const result = await payments.createInternalIdempotent(
      command.input,
      command.userId,
      command.input.idempotencyKey,
    );
    await send({ kind: "checkpoint", phase: command.mode, pid: process.pid, result });
    if (command.mode === "after-commit") await holdUntilKilled();
  } finally {
    await prisma.$disconnect();
  }
}

void main()
  .catch(async (error: unknown) => {
    await send({
      kind: "failure",
      message: error instanceof Error ? error.message : "Crash fixture failed",
    }).catch(() => {});
    process.exitCode = 1;
  })
  .finally(() => {
    if (process.connected) process.disconnect();
  });
