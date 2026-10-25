import assert from "node:assert/strict";
import test from "node:test";
import { SavingsService } from "../src/savings/savings.service.js";

const wallet = {
  id: "wallet",
  ledgerAccountId: "account",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "SANDBOX",
};
const vault = {
  id: "vault",
  ownerUserId: "owner",
  status: "ACTIVE",
  withdrawalPolicy: "OWNER_APPROVAL",
  wallet,
};
const allowed = { allowed: true, newOperationsEnabled: true, servicingEnabled: true };

function fixture(
  options: {
    prior?: boolean;
    terminal?: boolean;
    lostClaim?: boolean;
    failAudit?: boolean;
    posted?: boolean;
    completedRun?: boolean;
  } = {},
) {
  let state = {
    request: {
      id: "request",
      vaultId: "vault",
      requesterUserId: "member",
      destinationWalletId: "destination",
      amount: 9007199254740993n,
      status: options.terminal ? "EXECUTED" : "PENDING",
      ledgerTransactionId: null as string | null,
      decisionReason: null as string | null,
      createdAt: new Date(),
      decidedAt: null as Date | null,
      executedAt: null as Date | null,
    },
    rule: {
      id: "rule",
      vaultId: "vault",
      status: "PAUSED",
      nextExecutionAt: new Date("2020-01-01T00:00:00Z"),
      completedOccurrences: 1,
      endsAt: null as Date | null,
      maxOccurrences: null as number | null,
      amount: 100n,
      frequency: "MONTHLY",
      intervalDays: null,
    },
    postings: 0,
    audits: 0,
  };
  const environments: unknown[] = [];
  const database = {
    clientSavingsVaultWithdrawalRequest: {
      findFirst: () => Promise.resolve(state.request),
      updateMany: ({ data }: { data: Partial<typeof state.request> }) => {
        if (options.lostClaim) return Promise.resolve({ count: 0 });
        Object.assign(state.request, data);
        return Promise.resolve({ count: 1 });
      },
      update: ({ data }: { data: Partial<typeof state.request> }) => {
        Object.assign(state.request, data);
        return Promise.resolve(state.request);
      },
      findUniqueOrThrow: () => Promise.resolve(state.request),
    },
    clientSavingsRule: {
      findFirst: () => Promise.resolve(state.rule),
      updateMany: ({ data }: { data: Partial<typeof state.rule> }) => {
        Object.assign(state.rule, data);
        return Promise.resolve({ count: options.lostClaim ? 0 : 1 });
      },
      findUniqueOrThrow: () => Promise.resolve(state.rule),
    },
    clientSavingsRuleRun: {
      findUnique: () =>
        Promise.resolve(options.completedRun ? { status: "COMPLETED", failureCode: null } : null),
    },
    clientSavingsVault: { updateMany: () => Promise.resolve({ count: 1 }) },
    wallet: { findFirst: () => Promise.resolve({ ...wallet, id: "destination" }) },
    ledgerTransaction: {
      findUnique: () => Promise.resolve(options.prior ? { id: "legacy" } : null),
    },
    ledgerEntry: {
      groupBy: () =>
        Promise.resolve([{ direction: "CREDIT", _sum: { amount: 999999999999999999n } }]),
    },
    accessAudit: {
      create: () => {
        if (options.failAudit) throw Error("audit unavailable");
        state.audits++;
        return Promise.resolve({});
      },
    },
  };
  const service = new SavingsService(
    {
      clientSavingsVault: {
        findFirst: ({ where }: { where: { ownerUserId: string } }) =>
          Promise.resolve(where.ownerUserId === "owner" ? vault : null),
      },
      $transaction: async (
        callback: (db: typeof database) => Promise<unknown>,
        settings: unknown,
      ) => {
        assert.deepEqual(settings, { isolationLevel: "Serializable" });
        const snapshot = structuredClone(state);
        try {
          return await callback(database);
        } catch (error) {
          state = snapshot;
          throw error;
        }
      },
    } as never,
    {
      evaluate: (input: { environment: unknown }) => {
        environments.push(input.environment);
        return Promise.resolve(allowed);
      },
    } as never,
    {
      postTransactionWithClient: (db: unknown, input: { entries: { amount: string }[] }) => {
        assert.equal(db, database);
        assert.deepEqual(
          input.entries.map((entry) => entry.amount),
          ["9007199254740993", "9007199254740993"],
        );
        state.postings++;
        return Promise.resolve({
          id: "ledger",
          status: options.posted === false ? "PENDING" : "POSTED",
        });
      },
    } as never,
  );
  return { service, state: () => state, environments };
}

void test("withdrawal executes exact money and audit in the same serializable transaction", async () => {
  const f = fixture();
  const result = await f.service.decideWithdrawal("owner", "vault", "request", { approved: true });
  assert.equal(result.status, "EXECUTED");
  assert.equal(result.amount, "9007199254740993");
  assert.equal("destinationWalletId" in result, false);
  assert.equal("ledgerTransactionId" in result, false);
  assert.equal(f.state().postings, 1);
  assert.equal(f.state().audits, 1);
  assert.deepEqual(f.environments, ["SANDBOX"]);
});

void test("withdrawal rejection never posts money; foreign owners and terminal decisions are refused", async () => {
  const f = fixture();
  assert.equal(
    (
      await f.service.decideWithdrawal("owner", "vault", "request", {
        approved: false,
        reason: " Refus ",
      })
    ).status,
    "REJECTED",
  );
  assert.equal(f.state().request.decisionReason, "Refus");
  assert.equal(f.state().postings, 0);
  await assert.rejects(f.service.decideWithdrawal("other", "vault", "request", { approved: true }));
  const terminal = fixture({ terminal: true });
  await assert.rejects(
    terminal.service.decideWithdrawal("owner", "vault", "request", { approved: false }),
    /final/,
  );
});

void test("legacy postings block approval AND rejection without overwriting evidence", async () => {
  for (const approved of [true, false]) {
    const f = fixture({ prior: true });
    await assert.rejects(
      f.service.decideWithdrawal("owner", "vault", "request", { approved }),
      /reconciliation/,
    );
    assert.equal(f.state().request.status, "PENDING");
    assert.equal(f.state().postings, 0);
  }
});

void test("lost claims, failed audits and unposted Ledger responses roll back the decision", async () => {
  for (const options of [{ lostClaim: true }, { failAudit: true }, { posted: false }]) {
    const f = fixture(options);
    await assert.rejects(
      f.service.decideWithdrawal("owner", "vault", "request", { approved: true }),
    );
    assert.equal(f.state().request.status, "PENDING");
    assert.equal(f.state().postings, 0);
    assert.equal(f.state().audits, 0);
  }
});

void test("rule resume requires a future date and refuses historical Ledger/calendar ambiguity", async () => {
  const f = fixture();
  await assert.rejects(
    f.service.setRuleStatus("owner", "vault", "rule", { status: "ACTIVE" }),
    /future/,
  );
  const future = new Date(Date.now() + 86400000).toISOString();
  const result = await f.service.setRuleStatus("owner", "vault", "rule", {
    status: "ACTIVE",
    resumeAt: future,
  });
  assert.equal(result.status, "ACTIVE");
  assert.equal(result.nextExecutionAt.toISOString(), future);
  assert.equal(f.state().postings, 0);
  for (const options of [{ prior: true }, { completedRun: true }]) {
    const ambiguous = fixture(options);
    await assert.rejects(
      ambiguous.service.setRuleStatus("owner", "vault", "rule", {
        status: "ACTIVE",
        resumeAt: future,
      }),
      /reconciliation/,
    );
    assert.equal(ambiguous.state().rule.status, "PAUSED");
  }
});

void test("resume cannot extend a contractual end date or an exhausted occurrence count", async () => {
  for (const exhausted of [false, true]) {
    const f = fixture();
    if (exhausted) f.state().rule.maxOccurrences = 1;
    else f.state().rule.endsAt = new Date("2020-01-02T00:00:00Z");
    await assert.rejects(
      f.service.setRuleStatus("owner", "vault", "rule", {
        status: "ACTIVE",
        resumeAt: new Date(Date.now() + 86400000).toISOString(),
      }),
      /contractual/,
    );
    assert.equal(f.state().rule.status, "PAUSED");
    assert.equal(f.state().postings, 0);
  }
});
