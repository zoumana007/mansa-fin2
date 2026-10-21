import assert from "node:assert/strict";
import test from "node:test";
import { abandonWalletStatement } from "../src/api/wallet-statement-abandonment";
import {
  createWalletStatementRequestFlow,
  type StatementIntentStore,
} from "../src/services/wallet-statement-request-flow";

const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "private-fixture-token",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const period = { periodStart: "2024-03-30T23:00:00.000Z", periodEnd: "2024-03-31T22:00:00.000Z" };
const calendar = {
  expectedVersion: 2,
  period: { type: "DAY" as const, anchorDate: "2024-03-31" },
  timeZone: "Europe/Paris",
  startDate: "2024-03-31",
  endDate: "2024-04-01",
};
const key = () => "22222222-2222-4222-8222-222222222222";
const input = { ...period, walletId: session.payerWalletId, requestKey: key(), calendar };
const request = {
  ...period,
  requestKey: key(),
  calendar: { expectedVersion: 2, period: calendar.period },
};
const receipt = { outcome: "ABANDONED", walletId: session.payerWalletId, request };
const confirmation = {
  publicReference: `fnd_${"a".repeat(40)}`,
  sourceSnapshotHash: "b".repeat(64),
  status: "GENERATING" as const,
  officiallyIssued: false as const,
  artifactArchived: false,
};
const statement = {
  ...confirmation,
  kind: "WALLET_LEDGER_STATEMENT_V1",
  version: 1,
  walletId: session.payerWalletId,
  ...period,
  calendarPeriod: {
    rule: "ACCOUNT_CALENDAR_V1",
    timeZone: calendar.timeZone,
    timeZoneVersion: 2,
    request: calendar.period,
    startDate: calendar.startDate,
    endDate: calendar.endDate,
  },
};
const reply =
  (value: unknown, status = 201): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(value), { status }));
function memory() {
  let raw: string | null = null;
  const store: StatementIntentStore = {
    read: () => Promise.resolve(raw),
    write: (value) => {
      raw = value;
      return Promise.resolve();
    },
    remove: () => {
      raw = null;
      return Promise.resolve();
    },
  };
  return { store, raw: () => raw };
}

void test("terminal abandonment authenticates the exact durable intent without timezone overrides", async () => {
  const result = await abandonWalletStatement(session, input, (url, init) => {
    assert.equal(
      url,
      `https://api.test/v1/financial-documents/me/wallets/${session.payerWalletId}/statements/abandon`,
    );
    assert.ok(init);
    assert.equal(init.redirect, "error");
    assert.equal(new Headers(init.headers).get("authorization"), `Bearer ${session.accessToken}`);
    assert.equal(init.method, "POST");
    assert.ok(typeof init.body === "string");
    assert.deepEqual(JSON.parse(init.body), request);
    return reply(receipt)(url, init);
  });
  assert.deepEqual(result, { outcome: "ABANDONED" });
  assert.deepEqual(
    await abandonWalletStatement(session, input, reply({ outcome: "CREATED", statement })),
    { outcome: "CREATED", statement: confirmation },
  );
});

void test("changed identities, periods, calendar evidence and fabricated issuance cannot clear a request", async () => {
  for (const value of [
    null,
    {},
    { ...receipt, outcome: "PENDING" },
    { ...receipt, walletId: "other" },
    { ...receipt, request: { ...request, requestKey: "other" } },
    { ...receipt, request: { ...request, periodEnd: period.periodStart } },
    { ...receipt, request: { ...request, calendar: undefined } },
    { ...receipt, request: { ...request, calendar: { ...request.calendar, expectedVersion: 3 } } },
    {
      ...receipt,
      request: {
        ...request,
        calendar: { ...request.calendar, period: { type: "MONTH", anchorDate: "2024-03-31" } },
      },
    },
    { outcome: "CREATED", statement: { ...statement, officiallyIssued: true } },
    { outcome: "CREATED", statement: { ...statement, walletId: "other" } },
    { outcome: "CREATED", statement: { ...statement, calendarPeriod: undefined } },
  ])
    await assert.rejects(abandonWalletStatement(session, input, reply(value)));
  const legacy = { ...period, walletId: session.payerWalletId, requestKey: key() };
  await assert.rejects(abandonWalletStatement(session, legacy, reply(receipt)));
  assert.deepEqual(
    await abandonWalletStatement(
      session,
      legacy,
      reply({ ...receipt, request: { ...period, requestKey: key() } }),
    ),
    { outcome: "ABANDONED" },
  );
});

void test("unsafe destinations, HTTP failure and stalled bodies never confirm abandonment or leak internals", async () => {
  let calls = 0;
  await assert.rejects(
    abandonWalletStatement({ ...session, apiBaseUrl: "http://unsafe.test" }, input, () => {
      calls++;
      throw new Error("must not send");
    }),
  );
  assert.equal(calls, 0);
  for (const status of [400, 401, 403, 404, 409, 500]) {
    await assert.rejects(
      abandonWalletStatement(session, input, reply({ secret: "internal-secret" }, status)),
      (error: Error) => !error.message.includes("internal-secret"),
    );
  }
  await assert.rejects(
    abandonWalletStatement(
      session,
      input,
      () => Promise.resolve({ ok: true, json: () => new Promise(() => undefined) } as Response),
      5,
    ),
  );
});

void test("only a committed abandonment clears the pending record; a lost reply retries the same key", async () => {
  const { store, raw } = memory();
  const intents: unknown[] = [];
  let attempts = 0;
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.reject(new Error("uncertain")),
    undefined,
    undefined,
    (_session, intent) => {
      intents.push(intent);
      attempts++;
      return attempts === 1
        ? Promise.reject(new Error("lost reply"))
        : Promise.resolve({ outcome: "ABANDONED" });
    },
  );
  await assert.rejects(flow.submit({ ...period, calendar }));
  const saved = raw();
  await assert.rejects(flow.abandon(), /lost reply/);
  assert.equal(raw(), saved);
  assert.deepEqual(await flow.abandon(), { outcome: "ABANDONED" });
  assert.equal(raw(), null);
  assert.deepEqual(intents[0], intents[1]);
  assert.equal(await flow.abandon(), null);
});

void test("creation winning abandonment is durably recovered and never removed", async () => {
  const { store, raw } = memory();
  let calls = 0;
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.reject(new Error("uncertain")),
    undefined,
    undefined,
    () => {
      calls++;
      return Promise.resolve({ outcome: "CREATED", statement: confirmation });
    },
  );
  await assert.rejects(flow.submit(period));
  assert.deepEqual(await flow.abandon(), { outcome: "CREATED", statement: confirmation });
  assert.ok(raw());
  assert.deepEqual((await flow.restore())?.confirmed, confirmation);
  await flow.abandon();
  assert.equal(calls, 1);
});

void test("local removal failure retains a replayable record and the shared lock excludes mutations", async () => {
  const { store, raw } = memory();
  await assert.rejects(
    createWalletStatementRequestFlow(session, store, key, () =>
      Promise.reject(new Error("uncertain")),
    ).submit(period),
  );
  const saved = raw();
  const failing = createWalletStatementRequestFlow(
    session,
    { ...store, remove: () => Promise.reject(new Error("disk")) },
    key,
    undefined,
    undefined,
    undefined,
    () => Promise.resolve({ outcome: "ABANDONED" }),
  );
  await assert.rejects(failing.abandon(), /disk/);
  assert.equal(raw(), saved);
  let release: (() => void) | undefined;
  let notify: (() => void) | undefined;
  const entered = new Promise<void>((resolve) => {
    notify = resolve;
  });
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    undefined,
    undefined,
    undefined,
    () =>
      new Promise((resolve) => {
        release = () => {
          resolve({ outcome: "ABANDONED" });
        };
        assert.ok(notify);
        notify();
      }),
  );
  const pending = flow.abandon();
  await entered;
  assert.ok(release);
  await assert.rejects(flow.submit(period), /déjà en cours/);
  await assert.rejects(flow.reconcile(), /déjà en cours/);
  await assert.rejects(flow.abandon(), /déjà en cours/);
  await assert.rejects(flow.restore(), /déjà en cours/);
  release();
  await pending;
  assert.equal(raw(), null);
});
