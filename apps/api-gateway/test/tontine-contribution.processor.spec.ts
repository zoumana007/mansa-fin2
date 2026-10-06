import assert from "node:assert/strict";
import test from "node:test";
import { TontineContributionProcessor } from "../src/tontine/tontine-contribution.processor.js";

function contribution(status: "EXPECTED" | "GRACE_PERIOD", graceEndsAt: Date | null) {
  return {
    id: "contribution-id",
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
  };
  const notifications = {
    create: (value: unknown) => {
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
  };
  const notifications = {
    create: (value: unknown) => {
      notices.push(value);
      return Promise.resolve({});
    },
  };
  const processor = new TontineContributionProcessor(prisma as never, notifications as never);

  await processor.refreshDueContributionStates();

  assert.deepEqual(notices, []);
});
