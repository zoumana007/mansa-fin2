/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { PayAccessService } from "../src/pay/pay-access.service.js";

const membership = {
  id: "member-a",
  organizationId: "org-a",
  environment: "test",
  userId: "user-a",
  role: "CASHIER",
  scopeType: "STORES",
  status: "ACTIVE",
  validFrom: new Date("2026-01-01"),
  expiresAt: null,
  revokedAt: null,
  organization: { status: "ACTIVE" },
  storeScopes: [{ storeId: "store-a" }],
};

test("store-scoped members cannot enumerate another store", async () => {
  let storeWhere: unknown;
  const service = new PayAccessService({
    organizationMember: { findMany: () => Promise.resolve([membership]) },
    store: {
      findMany: ({ where }: { where: unknown }) => {
        storeWhere = where;
        return Promise.resolve([]);
      },
    },
  } as never);

  await service.listStores("org-a", "test", "user-a");
  assert.deepEqual(storeWhere, {
    organizationId: "org-a",
    environment: "test",
    id: { in: ["store-a"] },
  });
});

test("cross-tenant, revoked and expired memberships fail closed", async () => {
  for (const member of [
    null,
    { ...membership, status: "REVOKED", revokedAt: new Date() },
    { ...membership, expiresAt: new Date("2026-01-02") },
  ]) {
    const service = new PayAccessService({
      organizationMember: { findMany: () => Promise.resolve(member === null ? [] : [member]) },
    } as never);
    await assert.rejects(
      service.listStores("other-org", "test", "user-a"),
      (error: unknown) => error instanceof NotFoundException,
    );
  }
});

test("store-scoped membership is fail-closed when it has no explicit scope", async () => {
  const service = new PayAccessService({
    organizationMember: { findMany: () => Promise.resolve([{ ...membership, storeScopes: [] }]) },
    store: {
      findMany: ({ where }: { where: { id?: { in: string[] } } }) =>
        Promise.resolve(where.id?.in ?? []),
    },
  } as never);
  assert.deepEqual(await service.listStores("org-a", "test", "user-a"), []);
});

test("terminal listing ignores historical revoked bindings", async () => {
  let terminalWhere: unknown;
  const service = new PayAccessService({
    organizationMember: { findMany: () => Promise.resolve([membership]) },
    terminal: {
      findMany: ({ where }: { where: unknown }) => {
        terminalWhere = where;
        return Promise.resolve([]);
      },
    },
  } as never);

  await service.listTerminals("org-a", "test", "user-a");
  const selector = terminalWhere as {
    bindings: { some: { status: string; revokedAt: null; OR: unknown[]; register: unknown } };
  };
  assert.equal(selector.bindings.some.status, "ACTIVE");
  assert.equal(selector.bindings.some.revokedAt, null);
  assert.deepEqual(selector.bindings.some.register, { storeId: { in: ["store-a"] } });
  assert.equal(selector.bindings.some.OR.length, 2);
});

test("opening a session expires stale authority records before creating the replacement", async () => {
  const actions: string[] = [];
  const database = {
    posRegister: {
      findFirst: () =>
        Promise.resolve({ id: "register-a", storeId: "store-a", organizationId: "org-a" }),
    },
    organizationMember: { findMany: () => Promise.resolve([membership]) },
    operatorSession: {
      findMany: () => Promise.resolve([{ id: "expired-session" }]),
      updateMany: () => {
        actions.push("expire");
        return Promise.resolve({ count: 1 });
      },
      create: () => {
        actions.push("create");
        return Promise.resolve({ id: "new-session", status: "ACTIVE" });
      },
    },
    payFoundationAudit: {
      createMany: () => {
        actions.push("audit-expire");
        return Promise.resolve({ count: 1 });
      },
      create: () => Promise.resolve({}),
    },
  };
  const service = new PayAccessService({
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  } as never);

  await service.openSession(
    "org-a",
    "test",
    { registerId: "register-a", expiresAt: new Date(Date.now() + 60_000).toISOString() },
    "user-a",
  );
  assert.deepEqual(actions, ["expire", "audit-expire", "create"]);
});

test("concurrent active assignments are returned as retry-safe conflicts", async () => {
  const service = new PayAccessService({
    $transaction: () => Promise.reject(Object.assign(new Error("unique"), { code: "P2002" })),
  } as never);
  await assert.rejects(
    service.openSession(
      "org-a",
      "test",
      { registerId: "register-a", expiresAt: new Date(Date.now() + 60_000).toISOString() },
      "user-a",
    ),
    (error: unknown) => error instanceof ConflictException,
  );
});
