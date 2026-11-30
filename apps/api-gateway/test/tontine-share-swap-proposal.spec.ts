import assert from "node:assert/strict";
import { test } from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture() {
  const state = {
    authorized: true,
    open: false,
    conflicts: 0,
    rounds: [1, 2].map((number) => ({
      id: `round${String(number)}`,
      roundNumber: number,
      beneficiaryParticipationShareId: `share${String(number)}`,
      beneficiaryAllocationSnapshot: [{ memberId: "member", allocationBps: 10000 }],
      contributions: [{ status: "EXPECTED" }],
    })),
  };
  const calls = { attempts: 0, creates: 0, audits: 0 };
  let payload: unknown;
  const database = {
    tontine: {
      findFirst: (input: { where: { creatorUserId: string; status: { in: string[] } } }) => {
        assert.equal(input.where.creatorUserId, "creator");
        assert.deepEqual(input.where.status.in, ["ACTIVE", "PAUSED"]);
        return Promise.resolve(
          state.authorized
            ? {
                id: "group",
                ruleVersions: [{ version: 1, termsHash: "accepted-rules-hash" }],
                members: [{ userId: "amina" }, { userId: "fatou" }],
              }
            : null,
        );
      },
    },
    tontineRound: {
      findMany: (input: { where: { payoutStatus: string; opensAt: { gt: Date } } }) => {
        assert.equal(input.where.payoutStatus, "NOT_READY");
        assert.ok(input.where.opensAt.gt instanceof Date);
        return Promise.resolve(state.rounds);
      },
    },
    tontineDecision: {
      findFirst: (input: { where: { expiresAt: { gt: Date } } }) => {
        assert.ok(input.where.expiresAt.gt instanceof Date);
        return Promise.resolve(state.open ? { id: "open" } : null);
      },
      create: (input: { data: { payload: unknown } }) => {
        calls.creates += 1;
        payload = input.data.payload;
        return Promise.resolve({
          publicReference: "tnd_swap",
          status: "VOTING",
          type: "SHARE_ROTATION_SWAP",
        });
      },
    },
    tontineAudit: {
      create: () => {
        calls.audits += 1;
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    $transaction: (
      operation: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      calls.attempts += 1;
      if (state.conflicts > 0) {
        state.conflicts -= 1;
        return Promise.reject(Object.assign(new Error("retry"), { code: "P2034" }));
      }
      return operation(database);
    },
  };
  return {
    service: new TontineService(prisma as never, {} as never, {} as never),
    state,
    calls,
    payload: () => payload,
  };
}
const expiration = "2030-01-01T00:00:00Z";
void test("swap reason is persisted trimmed and invalid reasons never start a transaction", async () => {
  const valid = fixture();
  await valid.service.proposeShareRotationSwap(
    "creator",
    "tnt_test",
    ["tns_1", "tns_2"],
    expiration,
    "  Accord des membres  ",
  );
  assert.equal((valid.payload() as { reason: string }).reason, "Accord des membres");
  for (const reason of ["", "  ", "ab", "x".repeat(1001)]) {
    const invalid = fixture();
    await assert.rejects(
      invalid.service.proposeShareRotationSwap(
        "creator",
        "tnt_test",
        ["tns_1", "tns_2"],
        expiration,
        reason,
      ),
    );
    assert.equal(invalid.calls.attempts, 0);
  }
});
void test("swap proposal preserves the two round and share identities", async () => {
  const { service, payload, calls } = fixture();
  await service.proposeShareRotationSwap("creator", "tnt_test", ["tns_1", "tns_2"], expiration);
  assert.deepEqual(payload(), {
    shareReferences: ["tns_1", "tns_2"],
    roundIds: ["round1", "round2"],
    shareIds: ["share1", "share2"],
    initiatorUserId: "creator",
    ruleVersion: 1,
    termsHash: "accepted-rules-hash",
    positions: [
      { roundId: "round1", roundNumber: 1, shareId: "share1" },
      { roundId: "round2", roundNumber: 2, shareId: "share2" },
    ],
  });
  assert.equal(calls.creates, 1);
  assert.equal(calls.audits, 1);
});
void test("one, three or duplicated parts cannot enter the transaction", async () => {
  for (const references of [["tns_1"], ["tns_1", "tns_1"], ["tns_1", "tns_2", "tns_3"]]) {
    const { service, calls } = fixture();
    await assert.rejects(
      service.proposeShareRotationSwap("creator", "tnt_test", references, expiration),
    );
    assert.equal(calls.attempts, 0);
  }
});
void test("engaged contributions, missing rounds, open votes and unauthorized users cannot propose a swap", async () => {
  for (const kind of ["engaged", "missing", "duplicate", "open", "unauthorized"]) {
    const { service, state, calls } = fixture();
    if (kind === "engaged") {
      const contribution = state.rounds[0]?.contributions[0];
      assert.ok(contribution);
      contribution.status = "INITIATED";
    }
    if (kind === "missing") state.rounds.pop();
    if (kind === "duplicate") {
      const first = state.rounds[0];
      const second = state.rounds[1];
      assert.ok(first && second);
      second.beneficiaryParticipationShareId = first.beneficiaryParticipationShareId;
    }
    if (kind === "open") state.open = true;
    if (kind === "unauthorized") state.authorized = false;
    await assert.rejects(
      service.proposeShareRotationSwap("creator", "tnt_test", ["tns_1", "tns_2"], expiration),
    );
    assert.equal(calls.creates, 0);
  }
});
void test("serialization retry produces only one swap proposal and audit", async () => {
  const { service, state, calls } = fixture();
  state.conflicts = 2;
  await service.proposeShareRotationSwap("creator", "tnt_test", ["tns_1", "tns_2"], expiration);
  assert.deepEqual(calls, { attempts: 3, creates: 1, audits: 1 });
});
void test("round eligibility exposes no individual contribution details", async () => {
  const rounds = ["EXPECTED", "INITIATED", "CONFIRMED"].map((status) => ({
    opensAt: new Date("2030-01-01"),
    payoutStatus: "NOT_READY",
    beneficiaryParticipationShare: { publicReference: "tns_test" },
    beneficiaryAllocationSnapshot: [],
    contributions: [{ status }],
  }));
  const prisma = {
    tontine: { findFirst: () => Promise.resolve({ id: "group" }) },
    tontineRound: { findMany: () => Promise.resolve(rounds) },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);
  const result = await service.rounds("amina", "tnt_test");
  assert.deepEqual(
    result.map((round) => round.swapEligible),
    [true, false, false],
  );
  assert.deepEqual(
    result.map((round) => round.dueDateChangeEligible),
    [true, false, false],
  );
  assert.equal(JSON.stringify(result).includes("contributions"), false);
});
