import assert from "node:assert/strict";
import test from "node:test";
import { TontineDecisionProcessor } from "../src/tontine/tontine-decision.processor.js";
import { TontineInvitationProcessor } from "../src/tontine/tontine-invitation.processor.js";
import { tontineSchedulerBatches } from "../src/tontine/tontine-scheduler-batches.js";

function fixture(kind: "invitation" | "decision", size: number, failFirst = false) {
  const pending = kind === "invitation" ? "PENDING" : "VOTING";
  const rows = Array.from({ length: size }, (_, index) => ({
    id: `id_${String(index).padStart(5, "0")}`,
    tontineId: "group",
    recipientUserId: `user_${String(index)}`,
    publicReference: `ref_${String(index)}`,
    status: pending,
    expiresAt: new Date(0),
  }));
  const pages: (string | undefined)[] = [],
    audits: string[] = [],
    retired: string[] = [];
  let errors = 0,
    fail = failFirst,
    conflicts = 0,
    claims = 0;
  let selectedChange: "renewed" | "accepted" | "extended" | null = null;
  const table = {
    findMany: (input: {
      take: number;
      orderBy: unknown;
      where: { id?: { gt: string }; status: string; expiresAt: { lte: Date } };
    }) => {
      assert.equal(input.take, 500);
      assert.deepEqual(input.orderBy, { id: "asc" });
      const after = input.where.id?.gt;
      pages.push(after);
      const selected = rows
        .filter(
          (row) =>
            row.status === input.where.status &&
            row.expiresAt <= input.where.expiresAt.lte &&
            (after === undefined || row.id > after),
        )
        .slice(0, input.take)
        .map((row) => ({ ...row }));
      const first = rows[0];
      if (first && selectedChange) {
        if (selectedChange === "renewed") first.publicReference = "new_reference";
        if (selectedChange === "accepted") first.status = "ACCEPTED";
        if (selectedChange === "extended") first.expiresAt = new Date(Date.now() + 86400000);
        selectedChange = null;
      }
      return Promise.resolve(selected);
    },
    updateMany: (input: {
      where: { id: string; publicReference: string; status: string; expiresAt: { lte: Date } };
    }) => {
      claims++;
      const row = rows.find(
        (row) =>
          row.id === input.where.id &&
          row.publicReference === input.where.publicReference &&
          row.status === input.where.status &&
          row.expiresAt <= input.where.expiresAt.lte,
      );
      if (!row) return Promise.resolve({ count: 0 });
      row.status = "EXPIRED";
      return Promise.resolve({ count: 1 });
    },
  };
  const db = {
    tontineDecision: table,
    tontineInvitation: table,
    tontineMember: {
      updateMany: (input: { where: { userId: string; status: string } }) => {
        assert.equal(input.where.status, "INVITED");
        retired.push(input.where.userId);
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      create: (input: {
        data: { details: { invitationReference?: string; decisionReference?: string } };
      }) => {
        const ref =
          input.data.details.invitationReference ??
          input.data.details.decisionReference ??
          "missing";
        if (ref === "ref_0" && fail) {
          fail = false;
          return Promise.reject(new Error("audit unavailable"));
        }
        audits.push(ref);
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    ...db,
    $transaction: async (
      run: (client: typeof db) => Promise<void>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      if (conflicts > 0) {
        conflicts--;
        throw Object.assign(new Error("serialization"), { code: "P2034" });
      }
      const before = rows.map((row) => ({ ...row })),
        auditCount = audits.length,
        retiredCount = retired.length;
      try {
        await run(db);
      } catch (error) {
        rows.splice(0, rows.length, ...before);
        audits.length = auditCount;
        retired.length = retiredCount;
        throw error;
      }
    },
  };
  const processor =
    kind === "invitation"
      ? new TontineInvitationProcessor(prisma as never)
      : new TontineDecisionProcessor(prisma as never);
  Object.defineProperty(processor, "logger", {
    value: {
      error: () => {
        errors++;
      },
    },
  });
  const run = () =>
    processor instanceof TontineInvitationProcessor
      ? processor.expirePendingInvitations()
      : processor.expireOpenDecisions();
  return {
    rows,
    pages,
    audits,
    retired,
    run,
    errors: () => errors,
    claims: () => claims,
    conflict: (count: number) => {
      conflicts = count;
    },
    change: (value: typeof selectedChange) => {
      selectedChange = value;
    },
  };
}

for (const kind of ["invitation", "decision"] as const) {
  void test(`${kind}: expires beyond 500 with a stable cursor and no duplicate audit on replay`, async () => {
    const f = fixture(kind, 1001);
    await f.run();
    assert.deepEqual(f.pages, [undefined, "id_00499", "id_00999"]);
    assert.equal(f.audits.length, 1001);
    assert.equal(new Set(f.audits).size, 1001);
    assert.ok(f.rows.every((row) => row.status === "EXPIRED"));
    await f.run();
    assert.equal(f.audits.length, 1001);
  });
  void test(`${kind}: one audit failure rolls back only that record and retries it next run`, async () => {
    const f = fixture(kind, 501, true);
    await f.run();
    assert.equal(f.errors(), 1);
    assert.equal(f.audits.length, 500);
    assert.equal(f.rows[0]?.status, kind === "invitation" ? "PENDING" : "VOTING");
    assert.equal(f.retired.length, kind === "invitation" ? 500 : 0);
    await f.run();
    assert.equal(f.audits.length, 501);
    assert.equal(f.retired.length, kind === "invitation" ? 501 : 0);
  });
  void test(`${kind}: renewed, accepted or extended candidates cannot be expired from a stale selection`, async () => {
    for (const change of ["renewed", "accepted", "extended"] as const) {
      const f = fixture(kind, 1);
      f.change(change);
      await f.run();
      assert.equal(f.audits.length, 0);
      assert.equal(f.retired.length, 0);
    }
  });
  void test(`${kind}: serialization retries are bounded and cannot duplicate expiration`, async () => {
    const f = fixture(kind, 1);
    f.conflict(1);
    await f.run();
    assert.equal(f.audits.length, 1);
    assert.equal(f.errors(), 0);
    const blocked = fixture(kind, 1);
    blocked.conflict(3);
    await blocked.run();
    assert.equal(blocked.audits.length, 0);
    assert.equal(blocked.claims(), 0);
    assert.equal(blocked.errors(), 1);
  });
}
void test("shared batch reader terminates when a backend repeats its cursor", async () => {
  let reads = 0;
  for await (const batch of tontineSchedulerBatches(() => {
    reads++;
    return Promise.resolve(Array.from({ length: 500 }, () => ({ id: "same" })));
  }))
    assert.equal(batch.length, 500);
  assert.equal(reads, 2);
});
