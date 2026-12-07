import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { PrismaPg } from "@prisma/adapter-pg";
import type { PrismaService } from "../src/database/prisma.service.js";
import { PrismaClient } from "../src/generated/prisma/client.js";
import { SupportService } from "../src/support/support.service.js";
import { TransferService } from "../src/transfer/transfer.service.js";

const databaseUrl = process.env.SCHEDULED_SUPPORT_TEST_URL;

void test(
  "PostgreSQL: concurrent signals reuse one dossier, Control replies and no payment is posted",
  { skip: databaseUrl === undefined },
  async () => {
    assert.ok(databaseUrl);
    const url = new URL(databaseUrl);
    assert.match(
      url.searchParams.get("host") ?? "",
      /^\/private\/tmp\/mansa-support-run\.[A-Za-z0-9]+$/u,
    );
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
    const database = prisma as unknown as PrismaService;
    const support = new SupportService(database);
    const transfers = new TransferService(database, {} as never);
    try {
      const unique = randomUUID().replaceAll("-", "");
      const [owner, operator] = await Promise.all(
        ["owner", "operator"].map((role) =>
          prisma.user.create({
            data: { email: `${role}-${unique}@example.test`, countryCode: "ML", status: "ACTIVE" },
          }),
        ),
      );
      assert.ok(owner && operator);
      const scope = { currencyCode: "XOF", countryCode: "ML", environment: "SANDBOX" };
      const ledger = await prisma.ledgerAccount.create({
        data: {
          ...scope,
          publicReference: `la_${unique}`,
          ownerType: "USER",
          ownerId: owner.id,
          type: "LIABILITY",
          normalBalance: "CREDIT",
        },
      });
      const wallet = await prisma.wallet.create({
        data: {
          ...scope,
          publicReference: `wal_${unique}`,
          ownerType: "USER",
          ownerId: owner.id,
          ownerUserId: owner.id,
          type: "MAIN",
          ledgerAccountId: ledger.id,
        },
      });
      const date = new Date("2026-03-01T10:00:00Z");
      // Quote eligibility has its own integration suite. No debit or financial write is stubbed here.
      Object.assign(transfers, { quoteMansa: () => Promise.resolve({ canProceed: true }) });
      const command = {
        ...scope,
        senderWalletId: wallet.id,
        recipientHandle: "ami",
        amount: "500",
        frequency: "MONTHLY" as const,
        firstExecutionAt: "2099-04-01T10:00:00.000Z",
        idempotencyKey: unique,
      };
      const schedule = await transfers.createScheduled(command, owner.id);
      assert.equal((await transfers.createScheduled(command, owner.id)).id, schedule.id);
      await assert.rejects(
        transfers.transitionScheduled(schedule.publicReference, operator.id, "PAUSED"),
        /not found/u,
      );
      assert.equal(
        (await transfers.transitionScheduled(schedule.publicReference, owner.id, "PAUSED")).status,
        "PAUSED",
      );
      assert.equal(
        (await transfers.transitionScheduled(schedule.publicReference, owner.id, "ACTIVE")).status,
        "ACTIVE",
      );
      await transfers.transitionScheduled(schedule.publicReference, owner.id, "PAUSED");
      const run = await prisma.scheduledTransferRun.create({
        data: {
          scheduledTransferId: schedule.id,
          scheduledAt: date,
          status: "FAILED",
          failureCode: "EXECUTION_UNCONFIRMED",
        },
      });
      const snapshot = () =>
        Promise.all([
          prisma.transfer.count(),
          prisma.payment.count(),
          prisma.ledgerTransaction.count(),
        ]);
      const before = await snapshot();
      await assert.rejects(support.openScheduledRun(run.id, operator.id), /not found/u);
      const [first, duplicate] = await Promise.all([
        support.openScheduledRun(run.id, owner.id),
        support.openScheduledRun(run.id, owner.id),
      ]);
      assert.deepEqual(first, duplicate);
      assert.equal(await prisma.supportTicket.count({ where: { scheduledRunId: run.id } }), 1);
      await assert.rejects(support.getSelf(first.id, operator.id), /not found/u);
      const matching = await support.listOperations(schedule.publicReference);
      assert.deepEqual(
        matching.map(({ id }) => id),
        [first.id],
      );
      const control = await support.getOperation(first.id);
      assert.equal(control.scheduledContext?.result, "UNKNOWN");
      assert.equal(control.scheduledContext.paused, true);
      await support.replyOperation(
        first.id,
        { body: "Nous vérifions cette échéance.", expectedVersion: control.version },
        operator.id,
      );
      const mobile = await support.getSelf(first.id, owner.id);
      assert.equal(mobile.messages.at(-1)?.body, "Nous vérifions cette échéance.");
      const history = await transfers.listScheduledRuns(schedule.publicReference, owner.id);
      assert.equal(history.items[0]?.supportTicketId, first.id);
      assert.equal(await prisma.supportAudit.count({ where: { ticketId: first.id } }), 2);
      const cancelled = await transfers.transitionScheduled(
        schedule.publicReference,
        owner.id,
        "CANCELLED",
      );
      assert.equal(cancelled.status, "CANCELLED");
      assert.equal(
        (await transfers.transitionScheduled(schedule.publicReference, owner.id, "CANCELLED")).id,
        cancelled.id,
      );
      await assert.rejects(
        transfers.transitionScheduled(schedule.publicReference, owner.id, "ACTIVE"),
        /final/u,
      );
      assert.equal(
        await prisma.accessAudit.count({
          where: { targetType: "scheduled_transfer", targetId: schedule.id },
        }),
        5,
      );
      assert.equal(
        (await transfers.listScheduledRuns(schedule.publicReference, owner.id)).items[0]
          ?.supportTicketId,
        first.id,
      );
      assert.deepEqual(await snapshot(), before);
    } finally {
      await prisma.$disconnect();
    }
  },
);
