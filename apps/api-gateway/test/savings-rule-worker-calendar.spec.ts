import assert from "node:assert/strict";
import test from "node:test";
import { SavingsService } from "../src/savings/savings.service.js";

void test("savings worker preserves the first run's monthly anchor and rejects invalid calendars before posting", async () => {
  for (const invalid of [false, true]) {
    let postings = 0;
    const changes: Record<string, unknown>[] = [];
    const wallet = {
      id: "wallet",
      ledgerAccountId: "account",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "SANDBOX",
    };
    const rule = {
      id: "rule",
      nextExecutionAt: new Date("2026-02-28T17:45:12.123Z"),
      frequency: invalid ? "CUSTOM_DAYS" : "MONTHLY",
      intervalDays: invalid ? -1 : null,
      amount: 100n,
      endsAt: null,
      maxOccurrences: null,
      completedOccurrences: 1,
      runs: [{ scheduledAt: new Date("2026-01-31T17:45:12.123Z") }],
      vault: { id: "vault", status: "ACTIVE", ownerUserId: "owner", wallet },
      sourceWallet: { ...wallet, id: "source", ledgerAccountId: "source-account" },
    };
    const database = {
      ledgerEntry: {
        groupBy: () => Promise.resolve([{ direction: "CREDIT", _sum: { amount: 1000n } }]),
      },
      clientSavingsRuleRun: { update: () => Promise.resolve({}) },
      clientSavingsRule: {
        update: ({ data }: { data: Record<string, unknown> }) => {
          changes.push(data);
          return Promise.resolve({});
        },
      },
    };
    const service = new SavingsService(
      {
        clientSavingsRule: {
          findMany: () => Promise.resolve([{ id: "rule" }]),
          findFirst: (query: { include: { runs: unknown } }) => {
            assert.deepEqual(query.include.runs, {
              orderBy: { scheduledAt: "asc" },
              take: 1,
              select: { scheduledAt: true },
            });
            return Promise.resolve(rule);
          },
        },
        clientSavingsRuleRun: {
          upsert: () => Promise.resolve({ id: "run", status: "PROCESSING" }),
        },
        $transaction: (callback: (client: typeof database) => Promise<unknown>) =>
          callback(database),
      } as never,
      {
        evaluate: () =>
          Promise.resolve({ allowed: true, servicingEnabled: true, newOperationsEnabled: true }),
      } as never,
      {
        postTransactionWithClient: () => {
          postings++;
          return Promise.resolve({ id: "tx", status: "POSTED" });
        },
      } as never,
    );
    await service.runDueRules();
    assert.equal(postings, invalid ? 0 : 1);
    assert.equal(changes[0]?.status, invalid ? "PAUSED" : "ACTIVE");
    if (!invalid)
      assert.equal((changes[0].nextExecutionAt as Date).toISOString(), "2026-03-31T17:45:12.123Z");
  }
});
