/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException } from "@nestjs/common";

import { ProjectService } from "../src/project/project.service.js";

const enabled = { allowed: true, newOperationsEnabled: true, servicingEnabled: true };

test("project transitions require servicing capability in the project's country", async () => {
  let context: unknown;
  const service = new ProjectService(
    {
      clientProject: {
        findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML", status: "ACTIVE" }),
        update: () => Promise.resolve({}),
      },
    } as never,
    {
      evaluate: (value: unknown) => {
        context = value;
        return Promise.resolve({ ...enabled, servicingEnabled: false });
      },
    } as never,
  );

  await assert.rejects(
    service.transition("user-a", "project-a", "PAUSED"),
    (error: unknown) => error instanceof ConflictException,
  );
  assert.deepEqual(context, {
    capabilityKey: "projects",
    countryCode: "ML",
    environment: "DEVELOPMENT",
    surface: "CLIENT",
  });
});

test("project creation never bypasses a disabled new-operation capability", async () => {
  const service = new ProjectService(
    { clientProject: { create: () => Promise.resolve({}) } } as never,
    { evaluate: () => Promise.resolve({ ...enabled, newOperationsEnabled: false }) } as never,
  );

  await assert.rejects(
    service.create("user-a", {
      title: "Moto",
      category: "moto",
      targetAmount: "120000",
      currencyCode: "XOF",
      countryCode: "ML",
    }),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("project creation rejects a past target date server-side", async () => {
  const service = new ProjectService(
    { clientProject: { create: () => Promise.resolve({}) } } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );
  await assert.rejects(
    service.create("user-a", {
      title: "Moto",
      category: "moto",
      targetAmount: "120000",
      currencyCode: "XOF",
      countryCode: "ML",
      targetDate: "2020-01-01T00:00:00.000Z",
    }),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("project calculator uses its own capability and cannot imply credit availability", async () => {
  let key: string | undefined;
  const service = new ProjectService(
    {} as never,
    {
      evaluate: ({ capabilityKey }: { capabilityKey: string }) => {
        key = capabilityKey;
        return Promise.resolve(enabled);
      },
    } as never,
  );
  const plan = await service.calculate("user-a", {
    targetAmount: "100000",
    currentAmount: "0",
    targetDate: new Date(Date.now() + 14 * 86_400_000).toISOString(),
    countryCode: "ML",
  });
  assert.equal(key, "projectCalculator");
  assert.equal(plan.remaining, "100000");
  assert.equal("creditOffer" in plan, false);
});

test("purchase planner derives available funds from the authenticated wallet without creating a payment", async () => {
  let key: string | undefined;
  const service = new ProjectService(
    {} as never,
    {
      evaluate: ({ capabilityKey }: { capabilityKey: string }) => {
        key = capabilityKey;
        return Promise.resolve(enabled);
      },
    } as never,
    {
      getSelf: () => Promise.resolve({ countryCode: "ML" }),
      getSelfBalance: () => Promise.resolve({ availableBalance: "120000" }),
    } as never,
  );
  const plan = await service.purchasePlan("user-a", {
    walletId: "wallet-a",
    targetAmount: "100000",
    targetDate: new Date(Date.now() + 14 * 86_400_000).toISOString(),
  });
  assert.equal(key, "purchasePlanner");
  assert.equal(plan.canBuyNow, true);
  assert.equal(plan.availableAmount, "120000");
  assert.equal("creditOffer" in plan, false);
  await assert.rejects(
    service.purchasePlan("user-a", {
      walletId: "wallet-a",
      targetAmount: "100000",
      targetDate: new Date(Date.now() - 86_400_000).toISOString(),
    }),
    ConflictException,
  );
});

test("project status changes and their audit are committed together", async () => {
  let audit: Record<string, unknown> | undefined;
  const database = {
    clientProject: {
      findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML", status: "ACTIVE" }),
      update: () => Promise.resolve({ id: "project-a", status: "PAUSED" }),
    },
    clientProjectAudit: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        audit = data;
        return Promise.resolve({});
      },
    },
  };
  const service = new ProjectService(
    {
      ...database,
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );
  await service.transition("user-a", "project-a", "PAUSED");
  assert.deepEqual(audit, {
    projectId: "project-a",
    actorUserId: "user-a",
    action: "project.status.changed",
    fromStatus: "ACTIVE",
    toStatus: "PAUSED",
  });
});

test("project history is owner-scoped and returns only safe audit fields", async () => {
  let query: unknown;
  const service = new ProjectService(
    {
      clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
      clientProjectAudit: {
        findMany: (value: unknown) => {
          query = value;
          return Promise.resolve([]);
        },
      },
    } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );
  assert.deepEqual(await service.history("user-a", "project-a"), []);
  assert.deepEqual(query, {
    where: { projectId: "project-a" },
    orderBy: { createdAt: "desc" },
    select: { action: true, fromStatus: true, toStatus: true, createdAt: true },
    take: 100,
  });
});

test("project reminders are owner-scoped and reject past dates", async () => {
  const service = new ProjectService(
    {
      clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
      clientProjectReminder: { create: () => Promise.resolve({}) },
    } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );
  await assert.rejects(
    service.createReminder("user-a", "project-a", {
      title: "Préparer les documents",
      scheduledAt: "2020-01-01T00:00:00.000Z",
    }),
    (error: unknown) => error instanceof ConflictException,
  );
});

test("project reminder dismissal and audit are committed together", async () => {
  let audit: Record<string, unknown> | undefined;
  const database = {
    clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
    clientProjectReminder: {
      findFirst: () => Promise.resolve({ id: "reminder-a", status: "PENDING" }),
      update: () => Promise.resolve({}),
    },
    clientProjectAudit: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        audit = data;
        return Promise.resolve({});
      },
    },
  };
  const service = new ProjectService(
    {
      ...database,
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );
  await service.dismissReminder("user-a", "project-a", "reminder-a");
  assert.deepEqual(audit, {
    projectId: "project-a",
    actorUserId: "user-a",
    action: "project.reminder.dismissed",
  });
});

test("project deadlines are owner-scoped, capability-gated and cannot create debt", async () => {
  let capabilityKey: string | undefined;
  const service = new ProjectService(
    {
      clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
      clientProjectDeadline: { create: () => Promise.resolve({}) },
    } as never,
    {
      evaluate: ({ capabilityKey: value }: { capabilityKey: string }) => {
        capabilityKey = value;
        return Promise.resolve(enabled);
      },
    } as never,
  );
  await assert.rejects(
    service.createDeadline("user-a", "project-a", {
      title: "Frais",
      plannedAmount: "0",
      currencyCode: "XOF",
      scheduledAt: "2027-01-01T12:00:00.000Z",
    }),
    (error: unknown) => error instanceof ConflictException,
  );
  assert.equal(capabilityKey, "projectDeadlines");
});

test("project deadline changes and their audit are committed together", async () => {
  let audit: Record<string, unknown> | undefined;
  const database = {
    clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
    clientProjectDeadline: {
      findFirst: () => Promise.resolve({ id: "deadline-a", status: "PLANNED" }),
      update: () => Promise.resolve({}),
    },
    clientProjectAudit: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        audit = data;
        return Promise.resolve({});
      },
    },
  };
  const service = new ProjectService(
    {
      ...database,
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );
  await service.setDeadlineStatus("user-a", "project-a", "deadline-a", "COMPLETED");
  assert.deepEqual(audit, {
    projectId: "project-a",
    actorUserId: "user-a",
    action: "project.deadline.completed",
  });
});

test("project checklist is owner-scoped and enabled by its own capability", async () => {
  let capabilityKey: string | undefined;
  let query: unknown;
  const service = new ProjectService(
    {
      clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
      clientProjectChecklistItem: {
        findMany: (value: unknown) => {
          query = value;
          return Promise.resolve([]);
        },
      },
    } as never,
    {
      evaluate: ({ capabilityKey: key }: { capabilityKey: string }) => {
        capabilityKey = key;
        return Promise.resolve(enabled);
      },
    } as never,
  );

  assert.deepEqual(await service.checklist("user-a", "project-a"), []);
  assert.equal(capabilityKey, "projectChecklist");
  assert.deepEqual(query, { where: { projectId: "project-a" }, orderBy: { createdAt: "asc" } });
});

test("project checklist completion can only update an item belonging to the project", async () => {
  let data: Record<string, unknown> | undefined;
  const database = {
    clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
    clientProjectChecklistItem: {
      findFirst: () => Promise.resolve({ id: "item-a" }),
      update: ({ data: value }: { data: Record<string, unknown> }) => {
        data = value;
        return Promise.resolve({});
      },
    },
    clientProjectAudit: { create: () => Promise.resolve({}) },
  };
  const service = new ProjectService(
    {
      ...database,
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );

  await service.setChecklistItemCompleted("user-a", "project-a", "item-a", true);
  assert.ok(data?.completedAt instanceof Date);
});

test("project checklist completion and audit are committed together", async () => {
  let audit: Record<string, unknown> | undefined;
  const database = {
    clientProject: { findFirst: () => Promise.resolve({ id: "project-a", countryCode: "ML" }) },
    clientProjectChecklistItem: {
      findFirst: () => Promise.resolve({ id: "item-a" }),
      update: () => Promise.resolve({}),
    },
    clientProjectAudit: {
      create: ({ data }: { data: Record<string, unknown> }) => {
        audit = data;
        return Promise.resolve({});
      },
    },
  };
  const service = new ProjectService(
    {
      ...database,
      $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
    } as never,
    { evaluate: () => Promise.resolve(enabled) } as never,
  );
  await service.setChecklistItemCompleted("user-a", "project-a", "item-a", false);
  assert.deepEqual(audit, {
    projectId: "project-a",
    actorUserId: "user-a",
    action: "project.checklist_item.reopened",
  });
});
