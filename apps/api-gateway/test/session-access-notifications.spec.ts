/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import type { Prisma } from "../src/generated/prisma/client.js";
import { SessionAccessService } from "../src/identity/session-access.service.js";
import { NotificationService } from "../src/notification/notification.service.js";

test("session revocation creates a private security notification without session identifiers", async () => {
  const notifications: Record<string, unknown>[] = [];
  const database = {
    userSession: {
      findFirst: () =>
        Promise.resolve({
          id: "11111111-1111-4111-8111-111111111111",
          device: { name: "Téléphone", operatingSystem: "iOS", applicationVersion: "1.0" },
        }),
      updateMany: () => Promise.resolve({ count: 1 }),
    },
    accessAudit: { create: () => Promise.resolve({}) },
    user: {
      findUnique: (input: { select?: { wallets?: unknown } }) =>
        input.select?.wallets === undefined
          ? Promise.resolve({ id: "22222222-2222-4222-8222-222222222222" })
          : Promise.resolve({
              countryCode: "ML",
              consentRecords: [{ locale: "fr-FR" }],
              wallets: [{ environment: "test" }],
            }),
    },
    notification: {
      findUnique: () => Promise.resolve(null),
      create: ({ data }: { data: Record<string, unknown> }) => {
        notifications.push(data);
        return Promise.resolve({ id: "notification-id", ...data });
      },
    },
    notificationAudit: { create: () => Promise.resolve({}) },
  } as unknown as Prisma.TransactionClient;
  const prisma = {
    $transaction: (operation: (client: Prisma.TransactionClient) => unknown) => operation(database),
  };
  const service = new SessionAccessService(prisma as never, new NotificationService({} as never));

  await service.revokeSession("11111111-1111-4111-8111-111111111111", {
    userId: "22222222-2222-4222-8222-222222222222",
    sessionId: "33333333-3333-4333-8333-333333333333",
  });

  assert.equal(notifications.length, 1);
  const notification = notifications[0];
  if (notification === undefined) throw new Error("Expected a security notification");
  assert.equal(notification.category, "SECURITY");
  assert.equal(notification.sensitivity, "PRIVATE");
  assert.equal(notification.type, "identity.session.revoke");
  assert.equal(
    JSON.stringify(notification).includes("11111111-1111-4111-8111-111111111111"),
    false,
  );
  assert.equal(
    JSON.stringify(notification).includes("33333333-3333-4333-8333-333333333333"),
    false,
  );
});
