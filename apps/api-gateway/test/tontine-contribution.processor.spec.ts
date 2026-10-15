import assert from "node:assert/strict";
import test from "node:test";
import { TontineContributionProcessor } from "../src/tontine/tontine-contribution.processor.js";

function contribution(status: "EXPECTED" | "GRACE_PERIOD", graceEndsAt: Date | null) {
  return {
    id: "contribution-id",
    tontineId: "tontine-id",
    publicReference: "tnc_reference",
    status,
    round: { graceEndsAt },
    member: { userId: "member-id" },
    tontine: { countryCode: "ML", environment: "SANDBOX" },
  };
}

void test("a claimed due-state transition sends its matching member reminder", async () => {
  const notices: unknown[] = [];
  const prisma = {
    tontineContribution: {
      findMany: () => Promise.resolve([contribution("EXPECTED", new Date(Date.now() + 60_000))]),
      updateMany: () => Promise.resolve({ count: 1 }),
    },
    tontineAudit: { create: () => Promise.resolve({}) },
    $transaction: (callback: (client: unknown) => Promise<void>) => callback(prisma),
  };
  const notifications = {
    createWithClient: (_client: unknown, value: unknown) => {
      notices.push(value);
      return Promise.resolve({});
    },
  };
  const processor = new TontineContributionProcessor(prisma as never, notifications as never);

  await processor.refreshDueContributionStates();

  assert.equal(notices.length, 1);
  assert.deepEqual(notices[0], {
    recipientUserId: "member-id",
    type: "tontine.contribution.grace_period",
    category: "REMINDER",
    priority: "NORMAL",
    sensitivity: "PRIVATE",
    title: "Période de grâce",
    body: "Votre cotisation Tontine est en période de grâce.",
    locale: "fr-FR",
    countryCode: "ML",
    environment: "SANDBOX",
    idempotencyKey: "tontine-due-GRACE_PERIOD-tnc_reference",
    source: "tontine-scheduler",
    businessReference: "tnc_reference",
  });
});

void test("a lost due-state race does not send a stale member reminder", async () => {
  const notices: unknown[] = [];
  const prisma = {
    tontineContribution: {
      findMany: () => Promise.resolve([contribution("EXPECTED", new Date(0))]),
      updateMany: () => Promise.resolve({ count: 0 }),
    },
    tontineAudit: {
      create: () => {
        throw new Error("A lost claim must not create an audit");
      },
    },
    $transaction: (callback: (client: unknown) => Promise<void>) => callback(prisma),
  };
  const notifications = {
    createWithClient: (_client: unknown, value: unknown) => {
      notices.push(value);
      return Promise.resolve({});
    },
  };
  const processor = new TontineContributionProcessor(prisma as never, notifications as never);

  await processor.refreshDueContributionStates();

  assert.deepEqual(notices, []);
});

void test("absent or expired grace periods transition directly to late with matching date guards", async () => {
  for (const graceEndsAt of [null, new Date(0)]) {
    let query: unknown;
    let claim: unknown;
    let audit: unknown;
    let notice: { type: string } | undefined;
    const database = {
      tontineContribution: {
        findMany: (input: unknown) => {
          query = input;
          return Promise.resolve([contribution("EXPECTED", graceEndsAt)]);
        },
        updateMany: (input: unknown) => {
          claim = input;
          return Promise.resolve({ count: 1 });
        },
      },
      tontineAudit: {
        create: (input: unknown) => {
          audit = input;
          return Promise.resolve({});
        },
      },
    };
    const prisma = {
      ...database,
      $transaction: (
        callback: (client: typeof database) => Promise<void>,
        options: { isolationLevel: string },
      ) => {
        assert.equal(options.isolationLevel, "Serializable");
        return callback(database);
      },
    };
    const notifications = {
      createWithClient: (client: unknown, input: { type: string }) => {
        assert.equal(client, database);
        notice = input;
        return Promise.resolve({});
      },
    };
    await new TontineContributionProcessor(
      prisma as never,
      notifications as never,
    ).refreshDueContributionStates();
    const selection = query as {
      where: {
        status: { in: string[] };
        round: { dueAt: { lte: Date } };
        member: { status: string };
        tontine: { status: string };
      };
    };
    assert.deepEqual(selection.where.status.in, ["EXPECTED", "GRACE_PERIOD"]);
    assert.equal(selection.where.member.status, "ACTIVE");
    assert.equal(selection.where.tontine.status, "ACTIVE");
    assert.ok(selection.where.round.dueAt.lte instanceof Date);
    const update = claim as {
      where: {
        status: string;
        round: { dueAt: { lte: Date }; OR: unknown[] };
        member: { status: string };
        tontine: { status: string };
      };
      data: { status: string };
    };
    assert.equal(update.where.status, "EXPECTED");
    assert.equal(update.where.member.status, "ACTIVE");
    assert.equal(update.where.tontine.status, "ACTIVE");
    assert.equal(update.data.status, "LATE");
    assert.deepEqual(update.where.round.OR, [
      { graceEndsAt: null },
      { graceEndsAt: { lte: selection.where.round.dueAt.lte } },
    ]);
    assert.equal(notice?.type, "tontine.contribution.late");
    assert.deepEqual(audit, {
      data: {
        tontineId: "tontine-id",
        action: "tontine.contribution.late",
        details: { contributionReference: "tnc_reference", from: "EXPECTED", to: "LATE" },
      },
    });
  }
});

void test("an expired grace period advances from grace to late", async () => {
  let target = "";
  const database = {
    tontineContribution: {
      findMany: () => Promise.resolve([contribution("GRACE_PERIOD", new Date(0))]),
      updateMany: (input: { where: { status: string }; data: { status: string } }) => {
        assert.equal(input.where.status, "GRACE_PERIOD");
        target = input.data.status;
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: { create: () => Promise.resolve({}) },
  };
  const prisma = {
    ...database,
    $transaction: (callback: (client: typeof database) => Promise<void>) => callback(database),
  };
  await new TontineContributionProcessor(
    prisma as never,
    { createWithClient: () => Promise.resolve({}) } as never,
  ).refreshDueContributionStates();
  assert.equal(target, "LATE");
});

void test("audit or notification failures roll back the transition and allow the next run to retry", async () => {
  for (const failure of ["audit", "notification"]) {
    const store = { status: "EXPECTED", audits: 0, notices: 0 };
    let fail = true;
    const database = {
      tontineContribution: {
        findMany: () =>
          Promise.resolve(store.status === "EXPECTED" ? [contribution("EXPECTED", null)] : []),
        updateMany: () => {
          store.status = "LATE";
          return Promise.resolve({ count: 1 });
        },
      },
      tontineAudit: {
        create: () => {
          if (fail && failure === "audit") return Promise.reject(new Error("audit unavailable"));
          store.audits += 1;
          return Promise.resolve({});
        },
      },
    };
    const prisma = {
      ...database,
      $transaction: async (callback: (client: typeof database) => Promise<void>) => {
        const snapshot = { ...store };
        try {
          await callback(database);
        } catch (error) {
          Object.assign(store, snapshot);
          throw error;
        }
      },
    };
    const notifications = {
      createWithClient: () => {
        if (fail && failure === "notification")
          return Promise.reject(new Error("notification unavailable"));
        store.notices += 1;
        return Promise.resolve({});
      },
    };
    const processor = new TontineContributionProcessor(prisma as never, notifications as never);
    Object.defineProperty(processor, "logger", { value: { error: () => undefined } });
    await processor.refreshDueContributionStates();
    assert.deepEqual(store, { status: "EXPECTED", audits: 0, notices: 0 });
    fail = false;
    await processor.refreshDueContributionStates();
    await processor.refreshDueContributionStates();
    assert.deepEqual(store, { status: "LATE", audits: 1, notices: 1 });
  }
});

void test("upcoming reminders are restricted to active groups and do not change financial statuses", async () => {
  let query: unknown;
  const prisma = {
    tontineContribution: {
      findMany: (input: unknown) => {
        query = input;
        return Promise.resolve([]);
      },
    },
  };
  await new TontineContributionProcessor(
    prisma as never,
    {} as never,
  ).sendUpcomingContributionReminders();
  const selection = query as {
    where: { status: string; tontine: { status: string }; member: { status: string } };
  };
  assert.equal(selection.where.status, "EXPECTED");
  assert.equal(selection.where.tontine.status, "ACTIVE");
  assert.equal(selection.where.member.status, "ACTIVE");
});

void test("an upcoming reminder is discarded when the fresh active-context lookup no longer matches", async () => {
  let lookup: unknown;
  const db = {
    tontineContribution: {
      findMany: () => Promise.resolve([contribution("EXPECTED", null)]),
      findFirst: (input: unknown) => {
        lookup = input;
        return Promise.resolve(null);
      },
    },
  };
  const prisma = {
    ...db,
    $transaction: (
      run: (client: typeof db) => Promise<void>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      return run(db);
    },
  };
  const processor = new TontineContributionProcessor(
    prisma as never,
    {
      createWithClient: () => {
        throw new Error("Must not send stale reminder");
      },
    } as never,
  );
  let errors = 0;
  Object.defineProperty(processor, "logger", {
    value: {
      error: () => {
        errors++;
      },
    },
  });
  await processor.sendUpcomingContributionReminders();
  const selection = lookup as {
    where: {
      id: string;
      status: string;
      member: { status: string };
      tontine: { status: string };
      dueAt: { gt: Date; lte: Date };
    };
  };
  assert.equal(selection.where.id, "contribution-id");
  assert.equal(selection.where.status, "EXPECTED");
  assert.equal(selection.where.member.status, "ACTIVE");
  assert.equal(selection.where.tontine.status, "ACTIVE");
  assert.equal(
    selection.where.dueAt.lte.getTime() - selection.where.dueAt.gt.getTime(),
    86_400_000,
  );
  assert.equal(errors, 0);
});

void test("upcoming reminders use the fresh member and amounts instead of the earlier batch", async () => {
  const db = {
    tontineContribution: {
      findMany: () => Promise.resolve([contribution("EXPECTED", null)]),
      findFirst: () =>
        Promise.resolve({
          publicReference: "tnc_fresh",
          amountDue: 12345n,
          member: { userId: "current-member" },
          tontine: { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" },
        }),
    },
  };
  let attempts = 0;
  const notices: { recipientUserId: string; body: string }[] = [];
  const prisma = {
    ...db,
    $transaction: (run: (client: typeof db) => Promise<void>) => {
      attempts++;
      return attempts === 1
        ? Promise.reject(Object.assign(new Error("Serialization conflict"), { code: "P2034" }))
        : run(db);
    },
  };
  await new TontineContributionProcessor(
    prisma as never,
    {
      createWithClient: (_db: unknown, value: { recipientUserId: string; body: string }) => {
        notices.push(value);
        return Promise.resolve({});
      },
    } as never,
  ).sendUpcomingContributionReminders();
  assert.equal(attempts, 2);
  assert.equal(notices.length, 1);
  const notice = notices[0];
  assert.ok(notice);
  assert.equal(notice.recipientUserId, "current-member");
  assert.match(notice.body, /12345 XOF/);
});
