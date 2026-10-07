import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture() {
  const group = {
    id: "group",
    creatorUserId: "creator",
    countryCode: "ML",
    environment: "SANDBOX",
  };
  const state = {
    authorized: true,
    status: "PENDING",
    claim: 1,
    failures: 0,
    attempts: 0,
    existing: null as unknown,
    resolvedAt: null as Date | null,
  };
  const calls = { creates: 0, audits: 0, notices: 0 };
  const member = {
    id: "member",
    receivedTurnAt: new Date("2026-01-01") as Date | null,
    tontine: group,
    contributions: [
      { amountDue: 10000n, status: "CONFIRMED", dueAt: new Date("2026-01-01") },
      { amountDue: 5000n, status: "LATE", dueAt: new Date("2026-01-02") },
      { amountDue: 10000n, status: "PENDING", dueAt: new Date("2099-01-01") },
    ],
  };
  const database = {
    tontineMember: {
      findFirst: (input: { where: { userId: string; status: string } }) => {
        assert.equal(input.where.userId, "user");
        assert.equal(input.where.status, "ACTIVE");
        return Promise.resolve(state.authorized ? member : null);
      },
    },
    tontineExitRequest: {
      findFirst: (input: {
        where: {
          memberId?: string;
          member?: { userId: string; tontine: { publicReference: string } };
        };
      }) => {
        if (input.where.memberId !== undefined) return Promise.resolve(state.existing);
        assert.deepEqual(input.where.member, {
          userId: "user",
          tontine: { publicReference: "tnt" },
        });
        return Promise.resolve(
          state.authorized
            ? {
                id: "exit",
                publicReference: "tnx",
                status: state.status,
                resolvedAt: state.resolvedAt,
                tontine: group,
              }
            : null,
        );
      },
      create: (input: { data: { reason: string; assessmentSnapshot: unknown } }) => {
        calls.creates++;
        assert.equal(input.data.reason, "motif");
        state.existing = {
          publicReference: "tnx",
          status: "PENDING",
          assessmentSnapshot: input.data.assessmentSnapshot,
          requestedAt: new Date(),
        };
        return Promise.resolve(state.existing);
      },
      updateMany: (input: {
        where: { id: string; status: string };
        data: { resolvedAt: Date };
      }) => {
        assert.deepEqual(input.where, { id: "exit", status: "PENDING" });
        if (state.claim === 1) {
          state.status = "CANCELLED";
          state.resolvedAt = input.data.resolvedAt;
        }
        return Promise.resolve({ count: state.claim });
      },
    },
    tontineAudit: {
      create: () => {
        calls.audits++;
        return Promise.resolve();
      },
    },
  };
  const prisma = {
    $transaction: async (
      operation: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      state.attempts++;
      assert.equal(options.isolationLevel, "Serializable");
      if (state.failures-- > 0) throw Object.assign(new Error("conflict"), { code: "P2034" });
      return operation(database);
    },
  };
  const service = new TontineService(
    prisma as never,
    {
      createWithClient: () => {
        calls.notices++;
        return Promise.resolve();
      },
    } as never,
    {} as never,
  );
  return { state, calls, member, service };
}

void test("exit assessment retains received benefit, arrears and future obligations without financial writes", async () => {
  const f = fixture();
  const result = await f.service.requestExit("user", "tnt", "  motif  ");
  const snapshot = result.assessmentSnapshot as Record<string, unknown>;
  assert.equal(snapshot.classification, "AFTER_RECEIVED_TURN");
  assert.equal(snapshot.unsettledContributionAmount, "15000");
  assert.equal(snapshot.unsettledContributionCount, 2);
  assert.equal(snapshot.confirmedContributionCount, 1);
  assert.equal(snapshot.futureContributionCount, 1);
  assert.equal(snapshot.requiresReplacementReview, true);
  assert.deepEqual(f.calls, { creates: 1, audits: 1, notices: 1 });
});
void test("pending exit replay preserves complete response and captured obligations", async () => {
  const f = fixture();
  const original = await f.service.requestExit("user", "tnt", "motif");
  f.member.contributions.length = 0;
  assert.deepEqual(await f.service.requestExit("user", "tnt", "motif"), original);
  assert.deepEqual(f.calls, { creates: 1, audits: 1, notices: 1 });
});
void test("before-benefit assessment retains exact aggregated amounts beyond number precision", async () => {
  const f = fixture();
  f.member.receivedTurnAt = null;
  f.member.contributions = [
    { amountDue: 9007199254740993n, status: "PENDING", dueAt: new Date("2099-01-01") },
  ];
  const result = await f.service.requestExit("user", "tnt", "motif");
  const snapshot = result.assessmentSnapshot as Record<string, unknown>;
  assert.equal(snapshot.classification, "BEFORE_FIRST_BENEFIT");
  assert.equal(snapshot.receivedTurnAt, null);
  assert.equal(snapshot.unsettledContributionAmount, "9007199254740993");
});
void test("blank reason and unavailable active membership cannot create an exit", async () => {
  const f = fixture();
  await assert.rejects(f.service.requestExit("user", "tnt", "   "));
  assert.equal(f.state.attempts, 0);
  f.state.authorized = false;
  await assert.rejects(f.service.requestExit("user", "tnt", "motif"));
  assert.equal(f.calls.creates, 0);
});
void test("cancel replay preserves resolution date and emits effects once", async () => {
  const f = fixture();
  const original = await f.service.cancelExitRequest("user", "tnt", "tnx");
  assert.deepEqual(await f.service.cancelExitRequest("user", "tnt", "tnx"), original);
  assert.deepEqual(f.calls, { creates: 0, audits: 1, notices: 1 });
});
void test("lost cancellation claim cannot overwrite a concurrent decision or emit effects", async () => {
  const f = fixture();
  f.state.claim = 0;
  await assert.rejects(f.service.cancelExitRequest("user", "tnt", "tnx"));
  assert.deepEqual(f.calls, { creates: 0, audits: 0, notices: 0 });
});
void test("resolved and unauthorized exits cannot be cancelled", async () => {
  const f = fixture();
  f.state.status = "APPROVED";
  await assert.rejects(f.service.cancelExitRequest("user", "tnt", "tnx"));
  f.state.authorized = false;
  await assert.rejects(f.service.cancelExitRequest("user", "tnt", "tnx"));
  assert.equal(f.calls.audits, 0);
});
void test("serial conflicts retry twice then succeed, with bounded exhaustion", async () => {
  const f = fixture();
  f.state.failures = 2;
  await f.service.requestExit("user", "tnt", "motif");
  assert.equal(f.state.attempts, 3);
  const exhausted = fixture();
  exhausted.state.failures = 3;
  await assert.rejects(exhausted.service.cancelExitRequest("user", "tnt", "tnx"));
  assert.equal(exhausted.state.attempts, 3);
  assert.equal(exhausted.calls.audits, 0);
});
