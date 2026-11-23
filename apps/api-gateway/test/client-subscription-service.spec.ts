import assert from "node:assert/strict";
import test from "node:test";

import { ClientSubscriptionService } from "../src/client-subscription/client-subscription.service.js";
import { Prisma } from "../src/generated/prisma/client.js";

void test("Subscription pagination is owner-scoped and excludes archives", async () => {
  const rows = Array.from({ length: 101 }, (_, index) => ({ id: String(index) }));
  const service = new ClientSubscriptionService({
    clientSubscription: {
      findMany: (input: unknown) => {
        assert.deepEqual(input, {
          where: { ownerUserId: "owner-a", status: { not: "ARCHIVED" }, id: { gt: "cursor" } },
          orderBy: { id: "asc" },
          take: 101,
        });
        return Promise.resolve(rows);
      },
    },
  } as never);
  assert.deepEqual(await service.listPage("owner-a", "cursor"), {
    items: rows.slice(0, 100),
    nextCursor: "99",
  });
});

void test("A retried subscription creation returns the same subscription and rejects a changed payload", async () => {
  const subscription = { id: "sub-a", ownerUserId: "owner-a", status: "ACTIVE" };
  const requestKey = "00000000-0000-4000-8000-000000000001";
  let requestHash: string | undefined;
  const tx = {
    clientSubscription: { create: () => Promise.resolve(subscription) },
    clientSubscriptionCreationRequest: {
      create: ({
        data,
      }: {
        data: { requestHash: string; requestKey: string; ownerUserId: string };
      }) => {
        assert.equal(data.ownerUserId, "owner-a");
        assert.equal(data.requestKey, requestKey);
        if (requestHash !== undefined)
          throw new Prisma.PrismaClientKnownRequestError("duplicate", {
            code: "P2002",
            clientVersion: "test",
          });
        requestHash = data.requestHash;
        return Promise.resolve(data);
      },
    },
  };
  const service = new ClientSubscriptionService({
    $transaction: (run: (db: typeof tx) => Promise<unknown>) => run(tx),
    clientSubscriptionCreationRequest: {
      findUnique: (input: { where: unknown }) => {
        assert.deepEqual(input.where, {
          ownerUserId_requestKey: { ownerUserId: "owner-a", requestKey },
        });
        return Promise.resolve({ requestHash, subscription });
      },
    },
  } as never);
  const input = {
    displayName: "Musique",
    currencyCode: "EUR",
    amount: "100",
    frequency: "MONTHLY",
  } as const;
  assert.deepEqual(await service.create("owner-a", input, requestKey), subscription);
  assert.deepEqual(await service.create("owner-a", input, requestKey), subscription);
  await assert.rejects(
    service.create("owner-a", { ...input, amount: "101" }, requestKey),
    /could not be replayed/,
  );
});

void test("Subscription budgets upsert by authenticated owner and currency", async () => {
  const service = new ClientSubscriptionService({
    clientSubscriptionBudget: {
      upsert: (input: { where: unknown; create: { monthlyLimit: bigint } }) => {
        assert.deepEqual(input.where, {
          ownerUserId_currencyCode: { ownerUserId: "owner-a", currencyCode: "XOF" },
        });
        assert.equal(input.create.monthlyLimit, 9007199254740993n);
        return Promise.resolve(input.create);
      },
    },
  } as never);
  await service.saveBudget("owner-a", {
    currencyCode: "XOF",
    monthlyLimit: "9007199254740993",
    warningPercent: 80,
    enabled: true,
  });
  assert.throws(() =>
    service.saveBudget("owner-a", {
      currencyCode: "XOF",
      monthlyLimit: "9223372036854775808",
      warningPercent: 80,
      enabled: true,
    }),
  );
});

void test("A manual amount or currency edit records both values within the same transaction", async () => {
  const previous = { amount: 1200n, currencyCode: "EUR" };
  const updatedAt = new Date("2027-02-15T00:00:00.000Z");
  const writes: unknown[] = [];
  const tx = {
    clientSubscription: {
      findFirst: () => Promise.resolve(previous),
      updateManyAndReturn: (input: { where: unknown }) => {
        assert.deepEqual(input.where, {
          id: "sub-a",
          ownerUserId: "owner-a",
          status: { not: "ARCHIVED" },
          ...previous,
        });
        return Promise.resolve([{ amount: 1500n, currencyCode: "USD", updatedAt }]);
      },
    },
    clientSubscriptionPriceChange: {
      create: ({ data }: { data: unknown }) => {
        writes.push(data);
        return Promise.resolve(data);
      },
    },
  };
  const prisma = { $transaction: (run: (db: typeof tx) => Promise<unknown>) => run(tx) };
  const service = new ClientSubscriptionService(prisma as never);
  await service.replace("owner-a", "sub-a", {
    displayName: "Musique",
    currencyCode: "USD",
    amount: "1500",
    frequency: "MONTHLY",
  });
  assert.deepEqual(writes, [
    {
      subscriptionId: "sub-a",
      previousAmount: 1200n,
      previousCurrency: "EUR",
      amount: 1500n,
      currencyCode: "USD",
      changedAt: updatedAt,
    },
  ]);
});

void test("A concurrent amount change refuses the stale edit without recording history", async () => {
  const tx = {
    clientSubscription: {
      findFirst: () => Promise.resolve({ amount: 1200n, currencyCode: "EUR" }),
      updateManyAndReturn: () => Promise.resolve([]),
    },
  };
  const service = new ClientSubscriptionService({
    $transaction: (run: (db: typeof tx) => Promise<unknown>) => run(tx),
  } as never);
  await assert.rejects(
    service.replace("owner-a", "sub-a", {
      displayName: "Musique",
      currencyCode: "EUR",
      amount: "1500",
      frequency: "MONTHLY",
    }),
    /Client subscription is unavailable/,
  );
});

void test("Linking checks the posted transaction against the owner's wallet", async () => {
  let filter: unknown;
  const service = new ClientSubscriptionService({
    clientSubscription: { findFirst: () => Promise.resolve({ id: "subscription-a" }) },
    ledgerTransaction: {
      findFirst: (input: { where: unknown }) => {
        filter = input.where;
        return Promise.resolve(null);
      },
    },
  } as never);

  await assert.rejects(
    service.linkTransaction("owner-a", "subscription-a", "transaction-b"),
    /Client subscription transaction is unavailable/,
  );
  assert.deepEqual(filter, {
    id: "transaction-b",
    status: "POSTED",
    entries: { some: { account: { wallet: { ownerUserId: "owner-a" } } } },
  });
});

void test("A missing private subscription link is refused on removal", async () => {
  let filter: unknown;
  const service = new ClientSubscriptionService({
    clientSubscriptionTransaction: {
      deleteMany: (input: { where: unknown }) => {
        filter = input.where;
        return Promise.resolve({ count: 0 });
      },
    },
  } as never);

  await assert.rejects(service.unlinkTransaction("owner-a", "subscription-a", "transaction-a"));
  assert.deepEqual(filter, {
    ownerUserId: "owner-a",
    subscriptionId: "subscription-a",
    transactionId: "transaction-a",
    subscription: { ownerUserId: "owner-a" },
  });
});

void test("Client subscriptions remain private to their owner and exclude archives", async () => {
  let where: unknown;
  const prisma = {
    clientSubscription: {
      findMany: (input: { where: unknown }) => {
        where = input.where;
        return Promise.resolve([]);
      },
    },
  };
  const service = new ClientSubscriptionService(prisma as never);

  await service.list("owner-a");

  assert.deepEqual(where, {
    ownerUserId: "owner-a",
    status: { not: "ARCHIVED" },
  });
});

void test("Client subscription creation persists exact atoms and a custom cadence", async () => {
  let created: unknown;
  const prisma = {
    clientSubscription: {
      create: (input: { data: unknown }) => {
        created = input.data;
        return Promise.resolve(input.data);
      },
    },
  };
  const service = new ClientSubscriptionService(prisma as never);

  await service.create("owner-a", {
    displayName: "  Musique Mansa  ",
    currencyCode: "eur",
    amount: "1299",
    frequency: "CUSTOM_DAYS",
    customFrequencyDays: 14,
    nextBillingAt: "2027-02-15T00:00:00.000Z",
    trialEndsAt: "2027-02-14T00:00:00.000Z",
    reminderLeadDays: 0,
    category: "  Services  numériques ",
    note: "  Offre familiale  ",
    isEssential: true,
  });

  assert.deepEqual(created, {
    ownerUserId: "owner-a",
    displayName: "Musique Mansa",
    currencyCode: "EUR",
    amount: 1299n,
    frequency: "CUSTOM_DAYS",
    customFrequencyDays: 14,
    nextBillingAt: new Date("2027-02-15T00:00:00.000Z"),
    trialEndsAt: new Date("2027-02-14T00:00:00.000Z"),
    reminderLeadDays: 0,
    category: "Services numériques",
    note: "Offre familiale",
    isEssential: true,
    status: "ACTIVE",
  });
});

void test("Client subscription creation rejects invalid amounts, dates and custom frequencies", async () => {
  let calls = 0;
  const prisma = {
    clientSubscription: {
      create: () => {
        calls += 1;
        return Promise.resolve(null);
      },
    },
  };
  const service = new ClientSubscriptionService(prisma as never);

  await assert.rejects(
    service.create("owner-a", {
      displayName: "Service",
      currencyCode: "EUR",
      amount: "0",
      frequency: "MONTHLY",
    }),
  );
  await assert.rejects(
    service.create("owner-a", {
      displayName: "Service",
      currencyCode: "EUR",
      amount: "100",
      frequency: "CUSTOM_DAYS",
    }),
  );
  await assert.rejects(
    service.create("owner-a", {
      displayName: "Service",
      currencyCode: "EUR",
      amount: "100",
      frequency: "MONTHLY",
      nextBillingAt: "not-a-date",
    }),
  );

  assert.equal(calls, 0);
});

void test("Client subscription archive is owner-scoped and refuses unavailable records", async () => {
  let where: unknown;
  const prisma = {
    clientSubscription: {
      updateMany: (input: { where: unknown }) => {
        where = input.where;
        return Promise.resolve({ count: 1 });
      },
    },
  };
  const service = new ClientSubscriptionService(prisma as never);

  assert.deepEqual(await service.archive("owner-a", "subscription-a"), {
    id: "subscription-a",
    status: "ARCHIVED",
  });
  assert.deepEqual(where, {
    id: "subscription-a",
    ownerUserId: "owner-a",
    status: { not: "ARCHIVED" },
  });
});

void test("Client subscription status is owner-scoped and never restores an archive", async () => {
  let where: unknown;
  const prisma = {
    clientSubscription: {
      updateMany: (input: { where: unknown }) => {
        where = input.where;
        return Promise.resolve({ count: 1 });
      },
    },
  };
  const service = new ClientSubscriptionService(prisma as never);

  assert.deepEqual(await service.setStatus("owner-a", "subscription-a", "PAUSED"), {
    id: "subscription-a",
    status: "PAUSED",
  });
  assert.deepEqual(where, {
    id: "subscription-a",
    ownerUserId: "owner-a",
    status: { not: "ARCHIVED" },
  });
});
