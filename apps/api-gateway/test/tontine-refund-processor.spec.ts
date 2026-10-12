import assert from "node:assert/strict";
import test from "node:test";
import { Logger } from "@nestjs/common";
import { TontineRefundProcessor } from "../src/tontine/tontine-refund.processor.js";
import { validateEnvironment } from "../src/config/environment.js";
Logger.overrideLogger(false);
const actor = "00000000-0000-4000-8000-000000000001";
function setup() {
  const state = {
    enabled: false,
    actor,
    schema: true,
    reads: 0,
    fail: false,
    consent: true,
    notices: [] as string[],
    executions: [] as string[],
    queries: [] as unknown[],
    rows: ["a", "b"].map((id) => ({
      id,
      publicReference: `tnrf_${id}`,
      tontine: {
        id: "group",
        publicReference: "tnt_test",
        countryCode: "ML",
        environment: "SANDBOX",
      },
    })),
  };
  const prisma = {
    tontineDecision: { findFirst: () => Promise.resolve(state.consent ? { id: "consent" } : null) },
    $transaction: (
      run: (database: {
        tontineAudit: {
          findFirst: (input: {
            where: { details: { equals: string } };
          }) => Promise<{ id: string } | null>;
          create: (input: { data: { details: { refundReference: string } } }) => Promise<unknown>;
        };
      }) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      assert.equal(options.isolationLevel, "Serializable");
      return run({
        tontineAudit: {
          findFirst: (input) =>
            Promise.resolve(
              state.notices.includes(input.where.details.equals) ? { id: "notice" } : null,
            ),
          create: (input) => {
            state.notices.push(input.data.details.refundReference);
            return Promise.resolve({});
          },
        },
      });
    },
    $queryRaw: () => {
      state.reads++;
      return Promise.resolve([{ available: state.schema }]);
    },
    tontineRefundInstruction: {
      findMany: (input: unknown) => {
        state.queries.push(input);
        return Promise.resolve(state.rows);
      },
    },
  };
  const config = {
    get: (key: string) =>
      key === "TONTINE_REFUND_AUTOMATION_ENABLED" ? state.enabled : state.actor,
  };
  const settlements = {
    executeAutomatic: (
      _actor: string,
      group: string,
      refund: string,
      context: { countryCode: string; environment: string },
    ) => {
      assert.equal(_actor, actor);
      assert.equal(group, "tnt_test");
      assert.deepEqual(context, { countryCode: "ML", environment: "SANDBOX" });
      state.executions.push(refund);
      return state.fail && refund === "tnrf_a"
        ? Promise.reject(new Error("reconciliation"))
        : Promise.resolve({ status: "PAID" });
    },
  };
  return {
    state,
    processor: new TontineRefundProcessor(config as never, prisma as never, settlements as never),
  };
}
void test("worker is dormant without deployment activation, valid actor and settlement migration", async () => {
  const fixture = setup();
  await fixture.processor.settleApprovedAutomaticRefunds();
  assert.equal(fixture.state.reads, 0);
  fixture.state.enabled = true;
  fixture.state.actor = "invalid";
  await fixture.processor.settleApprovedAutomaticRefunds();
  assert.equal(fixture.state.reads, 0);
  fixture.state.actor = actor;
  fixture.state.schema = false;
  await fixture.processor.settleApprovedAutomaticRefunds();
  assert.equal(fixture.state.queries.length, 0);
});
void test("worker processes bounded opted-in approvals and isolates failed settlements", async () => {
  const fixture = setup();
  fixture.state.enabled = true;
  fixture.state.fail = true;
  await fixture.processor.settleApprovedAutomaticRefunds();
  assert.deepEqual(fixture.state.executions, ["tnrf_a", "tnrf_b"]);
  assert.deepEqual(fixture.state.queries[0], {
    where: {
      status: "APPROVED",
      settlement: null,
      tontine: {
        governancePolicy: { path: ["refundOperations", "automaticExecutionEnabled"], equals: true },
      },
    },
    select: {
      id: true,
      publicReference: true,
      tontine: {
        select: { id: true, publicReference: true, countryCode: true, environment: true },
      },
    },
    orderBy: { id: "asc" },
    take: 100,
  });
});
void test("worker overlap does not dispatch the same batch twice", async () => {
  let release = () => undefined;
  const gate = new Promise<{ available: boolean }[]>((resolve) => {
    release = () => {
      resolve([{ available: true }]);
    };
  });
  let reads = 0;
  const prisma = {
    $queryRaw: () => {
      reads++;
      return gate;
    },
    tontineRefundInstruction: { findMany: () => Promise.resolve([]) },
  };
  const config = { get: (key: string) => (key.endsWith("ENABLED") ? true : actor) };
  const processor = new TontineRefundProcessor(config as never, prisma as never, {} as never);
  const first = processor.settleApprovedAutomaticRefunds();
  await processor.settleApprovedAutomaticRefunds();
  assert.equal(reads, 1);
  release();
  await first;
});
void test("bounded keyset batches advance past failed candidates rather than starving later approvals", async () => {
  const fixture = setup();
  fixture.state.enabled = true;
  fixture.state.rows = Array.from({ length: 100 }, (_, index) => ({
    id: String(index).padStart(3, "0"),
    publicReference: `tnrf_${String(index)}`,
    tontine: {
      id: "group",
      publicReference: "tnt_test",
      countryCode: "ML",
      environment: "SANDBOX",
    },
  }));
  await fixture.processor.settleApprovedAutomaticRefunds();
  fixture.state.rows = [];
  await fixture.processor.settleApprovedAutomaticRefunds();
  const query = fixture.state.queries[1] as { where: { id: { gt: string } } };
  assert.equal(query.where.id.gt, "099");
  assert.equal(fixture.state.executions.length, 100);
});
void test("worker waits for approved consent and records one historical notice for repeated unconfirmed attempts", async () => {
  const fixture = setup();
  fixture.state.enabled = true;
  fixture.state.consent = false;
  await fixture.processor.settleApprovedAutomaticRefunds();
  assert.deepEqual(fixture.state.executions, []);
  assert.deepEqual(fixture.state.notices, []);
  fixture.state.consent = true;
  fixture.state.fail = true;
  await fixture.processor.settleApprovedAutomaticRefunds();
  await fixture.processor.settleApprovedAutomaticRefunds();
  assert.deepEqual(fixture.state.notices, ["tnrf_a"]);
});
void test("environment validation defaults to no automation and rejects ambiguous flags or unprovisioned actors", () => {
  const base = {
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    TOKEN_HASH_SECRET: "b".repeat(32),
    DATABASE_URL: "postgresql://localhost/test",
    WEBAUTHN_ORIGIN: "http://localhost",
    WEBAUTHN_RP_ID: "localhost",
  };
  assert.equal(validateEnvironment(base).TONTINE_REFUND_AUTOMATION_ENABLED, undefined);
  assert.equal(
    validateEnvironment({ ...base, TONTINE_REFUND_AUTOMATION_ENABLED: "false" })
      .TONTINE_REFUND_AUTOMATION_ENABLED,
    false,
  );
  assert.equal(
    validateEnvironment({
      ...base,
      TONTINE_REFUND_AUTOMATION_ENABLED: "true",
      TONTINE_REFUND_AUTOMATION_ACTOR_ID: actor,
    }).TONTINE_REFUND_AUTOMATION_ENABLED,
    true,
  );
  for (const input of [
    { TONTINE_REFUND_AUTOMATION_ENABLED: "yes" },
    { TONTINE_REFUND_AUTOMATION_ENABLED: "true" },
    { TONTINE_REFUND_AUTOMATION_ACTOR_ID: "invalid" },
  ])
    assert.throws(() => validateEnvironment({ ...base, ...input }));
});
