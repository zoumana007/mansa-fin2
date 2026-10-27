import assert from "node:assert/strict";
import test from "node:test";

import { NotFoundException } from "@nestjs/common";

import type { Prisma } from "../src/generated/prisma/client.js";
import { NotificationService } from "../src/notification/notification.service.js";

const input = {
  recipientUserId: "6f2448e2-f45c-4562-b943-d25254871674",
  type: "cash.deposit.completed",
  category: "TRANSACTION" as const,
  priority: "HIGH" as const,
  sensitivity: "PRIVATE" as const,
  title: "Dépôt confirmé",
  body: "Votre dépôt est confirmé.",
  locale: "fr-FR",
  countryCode: "ML",
  environment: "test",
  idempotencyKey: "cash-deposit-notification:operation-id",
  source: "cash-agent-service",
};

void test("transactional notification creation writes its audit with the notification", async () => {
  const auditWrites: unknown[] = [];
  const database = {
    notification: {
      findUnique: () => Promise.resolve(null),
      create: ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({
          id: "notification-id",
          ...data,
        }),
    },
    user: { findUnique: () => Promise.resolve({ id: input.recipientUserId }) },
    notificationAudit: {
      create: ({ data }: { data: unknown }) => {
        auditWrites.push(data);
        return Promise.resolve(data);
      },
    },
  } as unknown as Prisma.TransactionClient;
  const service = new NotificationService({} as never);

  const notification = await service.createWithClient(database, input, "actor-id");

  assert.equal(notification.id, "notification-id");
  assert.equal(auditWrites.length, 1);
  assert.deepEqual(auditWrites[0], {
    notificationId: "notification-id",
    actorUserId: "actor-id",
    action: "notification.create",
    details: { category: "TRANSACTION", priority: "HIGH" },
  });
});

void test("transactional notification creation rejects an unknown recipient", async () => {
  const database = {
    notification: { findUnique: () => Promise.resolve(null) },
    user: { findUnique: () => Promise.resolve(null) },
  } as unknown as Prisma.TransactionClient;
  const service = new NotificationService({} as never);

  await assert.rejects(service.createWithClient(database, input, "actor-id"), NotFoundException);
});

void test("trusted system notification creation records no fabricated user actor", async () => {
  let audit: unknown;
  const database = {
    notification: {
      findUnique: () => Promise.resolve(null),
      create: () => Promise.resolve({ id: "system-notification" }),
    },
    user: { findUnique: () => Promise.resolve({ id: input.recipientUserId }) },
    notificationAudit: {
      create: ({ data }: { data: unknown }) => {
        audit = data;
        return Promise.resolve({});
      },
    },
  } as unknown as Prisma.TransactionClient;
  await new NotificationService({} as never).createWithClient(database, input, null);
  assert.deepEqual(audit, {
    notificationId: "system-notification",
    actorUserId: null,
    action: "notification.create",
    details: {
      category: "TRANSACTION",
      priority: "HIGH",
      actorKind: "SYSTEM",
      source: input.source,
    },
  });
});
