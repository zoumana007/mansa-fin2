import assert from "node:assert/strict";
import test from "node:test";
import { BadRequestException, ConflictException } from "@nestjs/common";
import type { PrismaService } from "../src/database/prisma.service.js";
import { SupportService } from "../src/support/support.service.js";

function fixture(count: number) {
  const calls: { operation: string; input: unknown }[] = [];
  const database = {
    supportTicket: {
      updateMany(input: unknown) {
        calls.push({ operation: "update", input });
        return Promise.resolve({ count });
      },
    },
    supportMessage: {
      create(input: unknown) {
        calls.push({ operation: "message", input });
        return Promise.resolve({ id: "message-id" });
      },
    },
    supportAudit: {
      create(input: unknown) {
        calls.push({ operation: "audit", input });
        return Promise.resolve({ id: "audit-id" });
      },
    },
  };
  const prisma = {
    $transaction<T>(callback: (transaction: typeof database) => Promise<T>) {
      calls.push({ operation: "transaction", input: null });
      return callback(database);
    },
  };
  return { calls, service: new SupportService(prisma as unknown as PrismaService) };
}

void test("support refuses unmatched optimistic updates before message or audit creation", async () => {
  const { calls, service } = fixture(0);
  await assert.rejects(
    service.addSelfMessage("ticket-id", { body: "Bonjour", expectedVersion: 7 }, "user-id"),
    ConflictException,
  );
  assert.deepEqual(
    calls.map((call) => call.operation),
    ["transaction", "update"],
  );
  assert.deepEqual(calls[1]?.input, {
    where: {
      id: "ticket-id",
      requesterUserId: "user-id",
      version: 7,
      status: { not: "CLOSED" },
    },
    data: { version: { increment: 1 } },
  });
});

void test("support creates a normalized reply and versioned audit inside the transaction", async () => {
  const { calls, service } = fixture(1);
  assert.deepEqual(
    await service.addSelfMessage(
      "ticket-id",
      { body: "  Bonjour  ", expectedVersion: 7 },
      "user-id",
    ),
    { id: "message-id" },
  );
  assert.deepEqual(
    calls.map((call) => call.operation),
    ["transaction", "update", "message", "audit"],
  );
  assert.deepEqual(calls[2]?.input, {
    data: { ticketId: "ticket-id", authorUserId: "user-id", body: "Bonjour" },
  });
  assert.deepEqual(calls[3]?.input, {
    data: {
      ticketId: "ticket-id",
      actorUserId: "user-id",
      action: "support.message.create",
      details: { previousVersion: 7, version: 8 },
    },
  });
});

void test("support rejects blank replies before starting a database transaction", async () => {
  const { calls, service } = fixture(1);
  await assert.rejects(
    service.addSelfMessage("ticket-id", { body: " \n\t ", expectedVersion: 7 }, "user-id"),
    BadRequestException,
  );
  assert.deepEqual(calls, []);
});

void test("operator replies are customer-visible and audited with the operator identity", async () => {
  const { calls, service } = fixture(1);
  await service.replyOperation(
    "ticket-id",
    { body: "  Assistance  ", expectedVersion: 2 },
    "operator-id",
  );
  assert.deepEqual(calls[1]?.input, {
    where: { id: "ticket-id", version: 2, status: { not: "CLOSED" } },
    data: { version: { increment: 1 } },
  });
  assert.deepEqual(calls[2]?.input, {
    data: {
      ticketId: "ticket-id",
      authorUserId: "operator-id",
      body: "Assistance",
      visibility: "CUSTOMER",
    },
  });
  assert.deepEqual(calls[3]?.input, {
    data: {
      ticketId: "ticket-id",
      actorUserId: "operator-id",
      action: "support.operator.reply",
      details: { previousVersion: 2, version: 3 },
    },
  });
});

void test("operator conflicts and blank replies do not persist messages", async () => {
  const { calls, service } = fixture(0);
  await assert.rejects(
    service.replyOperation("ticket-id", { body: "Bonjour", expectedVersion: 1 }, "operator-id"),
    ConflictException,
  );
  assert.deepEqual(
    calls.map((call) => call.operation),
    ["transaction", "update"],
  );
  const blank = fixture(1);
  await assert.rejects(
    blank.service.replyOperation("ticket-id", { body: "   ", expectedVersion: 1 }, "operator-id"),
    BadRequestException,
  );
  assert.deepEqual(blank.calls, []);
});

void test("idempotent support creation replays only the exact same request", async () => {
  const existing = {
    id: "ticket-id",
    publicReference: "stable-reference",
    requesterUserId: "user-id",
    productCode: "cash_network",
    categoryCode: "cash_deposit_dispute",
    subject: "Contestation Cash DEP-1",
    description: "Le montant remis est incorrect.",
    priority: "NORMAL",
    correlationId: "DEP-1",
  };
  const prisma = {
    wallet: {
      findFirst: () => Promise.resolve({ countryCode: "ML", environment: "production" }),
    },
    $transaction: () =>
      Promise.reject(Object.assign(new Error("unique constraint"), { code: "P2002" })),
    supportTicket: {
      findFirst: () => Promise.resolve(existing),
    },
  };
  const service = new SupportService(prisma as never);
  const input = {
    productCode: "cash_network",
    categoryCode: "cash_deposit_dispute",
    subject: "Contestation Cash DEP-1",
    description: "Le montant remis est incorrect.",
    priority: "NORMAL" as const,
    correlationId: "DEP-1",
  };

  assert.equal(await service.createSelfIdempotent(input, "user-id", "deposit:1"), existing);
  await assert.rejects(
    service.createSelfIdempotent(
      { ...input, description: "Une autre contestation incompatible." },
      "user-id",
      "deposit:1",
    ),
    ConflictException,
  );
});

void test("a replayed reply returns the original message without incrementing the ticket again", async () => {
  let version = 1;
  let audits = 0;
  let saved: { id: string; ticketId: string; authorUserId: string; body: string } | undefined;
  const database = {
    supportTicket: {
      updateMany: ({ where }: { where: { version: number } }) => {
        if (where.version !== version) return Promise.resolve({ count: 0 });
        version++;
        return Promise.resolve({ count: 1 });
      },
    },
    supportMessage: {
      create: ({ data }: { data: NonNullable<typeof saved> }) => Promise.resolve((saved = data)),
    },
    supportAudit: { create: () => Promise.resolve(++audits) },
  };
  const prisma = {
    $transaction: <T>(callback: (db: typeof database) => Promise<T>) => callback(database),
    supportMessage: {
      findFirst: ({
        where,
      }: {
        where: {
          id: string;
          ticketId: string;
          authorUserId: string;
          ticket: { requesterUserId: string };
        };
      }) =>
        Promise.resolve(
          saved?.id === where.id &&
            saved.ticketId === where.ticketId &&
            saved.authorUserId === where.authorUserId &&
            where.ticket.requesterUserId === "alice"
            ? saved
            : null,
        ),
    },
  };
  const service = new SupportService(prisma as unknown as PrismaService);
  const request = { body: "Bonjour", expectedVersion: 1 };
  const key = "stable-reply-attempt";
  const first = await service.addSelfMessage("ticket-id", request, "alice", key);
  assert.match(first.id, /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(await service.addSelfMessage("ticket-id", request, "alice", key), first);
  await assert.rejects(
    service.addSelfMessage("ticket-id", { ...request, body: "Autre message" }, "alice", key),
    ConflictException,
  );
  await assert.rejects(service.addSelfMessage("ticket-id", request, "bob", key), ConflictException);
  assert.equal(version, 2);
  assert.equal(audits, 1);
});
