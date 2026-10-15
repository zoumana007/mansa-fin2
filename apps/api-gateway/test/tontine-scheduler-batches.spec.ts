import assert from "node:assert/strict";
import test from "node:test";
import { TontineContributionProcessor } from "../src/tontine/tontine-contribution.processor.js";

function fixture(size: number, failFirst = false) {
  const rows = Array.from({ length: size }, (_, index) => ({
    id: `id_${String(index).padStart(5, "0")}`,
    tontineId: "tontine",
    publicReference: `ref_${String(index)}`,
    status: "EXPECTED",
    amountDue: 10_000n,
    dueAt: new Date(0),
    round: { graceEndsAt: null },
    member: { userId: "member" },
    tontine: { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" },
  }));
  const pages: (string | undefined)[] = [];
  const notices: string[] = [];
  let errors = 0;
  const database = {
    tontineContribution: {
      findMany: (input: {
        where: { id?: { gt: string } };
        take: number;
        orderBy: { id: string };
      }) => {
        assert.equal(input.take, 500);
        assert.deepEqual(input.orderBy, { id: "asc" });
        const after = input.where.id?.gt;
        pages.push(after);
        return Promise.resolve(
          rows.filter((row) => after === undefined || row.id > after).slice(0, input.take),
        );
      },
      updateMany: () => Promise.resolve({ count: 1 }),
      findFirst: (input: { where: { id: string } }) =>
        Promise.resolve(rows.find((row) => row.id === input.where.id) ?? null),
    },
    tontineAudit: { create: () => Promise.resolve({}) },
  };
  const notify = (input: { businessReference: string }) => {
    if (failFirst && input.businessReference === "ref_0")
      return Promise.reject(new Error("temporary notification failure"));
    notices.push(input.businessReference);
    return Promise.resolve({});
  };
  const prisma = {
    ...database,
    $transaction: (callback: (client: typeof database) => Promise<void>) => callback(database),
  };
  const processor = new TontineContributionProcessor(
    prisma as never,
    {
      create: notify,
      createWithClient: (_client: unknown, input: { businessReference: string }) => notify(input),
    } as never,
  );
  Object.defineProperty(processor, "logger", {
    value: {
      error: () => {
        errors += 1;
      },
    },
  });
  return { processor, pages, notices, errors: () => errors };
}

void test("upcoming reminders paginate past 500 without skipping or repeating contributions", async () => {
  const { processor, pages, notices } = fixture(1_001);
  await processor.sendUpcomingContributionReminders();
  assert.deepEqual(pages, [undefined, "id_00499", "id_00999"]);
  assert.equal(notices.length, 1_001);
  assert.equal(new Set(notices).size, 1_001);
  assert.equal(notices.at(-1), "ref_1000");
});

void test("due-state processing paginates past 500 while retaining each contribution", async () => {
  const { processor, pages, notices } = fixture(501);
  await processor.refreshDueContributionStates();
  assert.deepEqual(pages, [undefined, "id_00499"]);
  assert.equal(notices.length, 501);
  assert.equal(new Set(notices).size, 501);
});

void test("one failing reminder does not block the rest of its page or later pages", async () => {
  const { processor, notices, errors } = fixture(501, true);
  await processor.sendUpcomingContributionReminders();
  assert.equal(errors(), 1);
  assert.equal(notices.length, 500);
  assert.equal(notices.at(-1), "ref_500");
});

void test("one failed due-state transaction does not stop other contributions", async () => {
  const { processor, notices, errors } = fixture(501, true);
  await processor.refreshDueContributionStates();
  assert.equal(errors(), 1);
  assert.equal(notices.length, 500);
  assert.equal(notices.at(-1), "ref_500");
});

void test("an exact full page performs one final empty read and then stops", async () => {
  const { processor, pages, notices } = fixture(500);
  await processor.sendUpcomingContributionReminders();
  assert.deepEqual(pages, [undefined, "id_00499"]);
  assert.equal(notices.length, 500);
});
