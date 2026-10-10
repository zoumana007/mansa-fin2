import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

function fixture(
  status: string,
  options: {
    conflicts?: number;
    failure?: "audit" | "notification";
    stale?: boolean;
    missing?: boolean;
  } = {},
) {
  let attempts = 0;
  const committed: string[] = [];
  const records: unknown[] = [];
  const prisma = {
    $transaction: async (
      operation: (database: unknown) => Promise<unknown>,
      configuration: unknown,
    ) => {
      assert.deepEqual(configuration, { isolationLevel: "Serializable" });
      attempts++;
      if (attempts <= (options.conflicts ?? 0))
        throw Object.assign(new Error("Serialization failure"), { code: "P2034" });
      const pending: string[] = [];
      const database = {
        pending,
        tontineDispute: {
          findFirst: (query: unknown) => {
            records.push(query);
            return Promise.resolve(
              options.missing
                ? null
                : {
                    id: "dispute",
                    tontineId: "group",
                    publicReference: "tndsp_test",
                    status,
                    openedByUserId: "member",
                    tontine: { countryCode: "ML", environment: "development" },
                  },
            );
          },
          updateMany: (query: unknown) => {
            records.push(query);
            pending.push("update");
            return Promise.resolve({ count: options.stale ? 0 : 1 });
          },
        },
        tontineAudit: {
          create: (query: unknown) => {
            records.push(query);
            if (options.failure === "audit") return Promise.reject(new Error("Audit failure"));
            pending.push("audit");
            return Promise.resolve({});
          },
        },
      };
      const result = await operation(database);
      committed.push(...pending);
      return result;
    },
  };
  const notifications = {
    createWithClient: (database: { pending: string[] }, query: unknown) => {
      records.push(query);
      if (options.failure === "notification")
        return Promise.reject(new Error("Notification failure"));
      database.pending.push("notification");
      return Promise.resolve({});
    },
  };
  return {
    service: new TontineService(prisma as never, notifications as never, {} as never),
    committed,
    records,
    attempts: () => attempts,
  };
}
const transitions = [
  ["TRIAGE", ["OPEN"], "TRIAGED"],
  ["REQUEST_EVIDENCE", ["TRIAGED"], "EVIDENCE_REQUESTED"],
  ["BEGIN_REVIEW", ["TRIAGED", "EVIDENCE_REQUESTED"], "UNDER_REVIEW"],
  ["RESOLVE", ["UNDER_REVIEW"], "RESOLVED"],
  ["ALLOW_APPEAL", ["RESOLVED"], "APPEAL_ALLOWED"],
  ["FINALIZE", ["RESOLVED", "APPEAL_ALLOWED"], "FINAL"],
] as const;

void test("every dispute action enforces its lifecycle, including direct documented finalization", async () => {
  for (const [action, allowed, target] of transitions) {
    for (const status of [
      "OPEN",
      "TRIAGED",
      "EVIDENCE_REQUESTED",
      "UNDER_REVIEW",
      "RESOLVED",
      "APPEAL_ALLOWED",
      "FINAL",
    ]) {
      const run = fixture(status);
      const operation = run.service.transitionDispute(
        "operator",
        "tnt_group",
        "tndsp_test",
        action,
        "Décision documentée",
      );
      if ((allowed as readonly string[]).includes(status)) {
        const result = await operation;
        assert.equal(result.status, target);
        assert.deepEqual(run.committed, ["update", "audit", "notification"]);
        assert.deepEqual(run.records[1], {
          where: { id: "dispute", status },
          data: {
            status: target,
            ...(action === "RESOLVE" ? { resolvedAt: result.resolvedAt } : {}),
          },
        });
        const audit = JSON.stringify(run.records[2]);
        assert.match(audit, new RegExp(`"from":"${status}"`));
        assert.doesNotMatch(JSON.stringify(run.records[3]), /Décision documentée/);
      } else {
        await assert.rejects(operation, /transition is no longer available/);
        assert.deepEqual(run.committed, []);
      }
    }
  }
});

void test("invalid actions and invalid notes never start a transaction", async () => {
  const run = fixture("UNDER_REVIEW");
  for (const action of ["unknown", "constructor", "__proto__"])
    await assert.rejects(
      run.service.transitionDispute("operator", "group", "dispute", action as never),
      /Invalid dispute review action/,
    );
  for (const note of [" ", "x".repeat(1001)])
    await assert.rejects(
      run.service.transitionDispute("operator", "group", "dispute", "RESOLVE", note),
      /Invalid dispute decision note/,
    );
  for (const action of ["RESOLVE", "FINALIZE"] as const)
    await assert.rejects(
      run.service.transitionDispute("operator", "group", "dispute", action),
      /resolution note is required/,
    );
  assert.equal(run.attempts(), 0);
});

void test("missing or concurrently changed disputes cannot produce audit or notification", async () => {
  for (const options of [{ missing: true }, { stale: true }]) {
    const run = fixture("OPEN", options);
    await assert.rejects(run.service.transitionDispute("operator", "group", "dispute", "TRIAGE"));
    assert.deepEqual(run.committed, []);
    assert.equal(run.attempts(), 1);
  }
});

void test("audit and notification errors roll back the complete decision without retries", async () => {
  for (const failure of ["audit", "notification"] as const) {
    const run = fixture("OPEN", { failure });
    await assert.rejects(
      run.service.transitionDispute("operator", "group", "dispute", "TRIAGE"),
      /failure/i,
    );
    assert.deepEqual(run.committed, []);
    assert.equal(run.attempts(), 1);
  }
});

void test("serialization retries are bounded and commit only one audit and notification", async () => {
  const run = fixture("OPEN", { conflicts: 2 });
  await run.service.transitionDispute("operator", "group", "dispute", "TRIAGE");
  assert.equal(run.attempts(), 3);
  assert.deepEqual(run.committed, ["update", "audit", "notification"]);
  const exhausted = fixture("OPEN", { conflicts: 3 });
  await assert.rejects(
    exhausted.service.transitionDispute("operator", "group", "dispute", "TRIAGE"),
    /Serialization failure/,
  );
  assert.equal(exhausted.attempts(), 3);
  assert.deepEqual(exhausted.committed, []);
});
