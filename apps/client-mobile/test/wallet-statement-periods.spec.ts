import assert from "node:assert/strict";
import test from "node:test";
import {
  parseAccountStatementCalendar,
  prepareStatementCalendarRequest,
  resolveWalletStatementPeriod,
} from "../src/api/wallet-statement-periods";
import {
  prepareWalletStatementRequest,
  requestWalletStatement,
  type RequestedWalletStatement,
  type WalletStatementRequest,
} from "../src/api/wallet-statements";
import {
  createWalletStatementRequestFlow,
  type StatementIntentStore,
} from "../src/services/wallet-statement-request-flow";

const session = {
  apiBaseUrl: "https://api.test/",
  accessToken: "private-test-token",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const periodRequest = { type: "DAY" as const, anchorDate: "2024-03-31" };
const calendar = {
  expectedVersion: 2,
  period: periodRequest,
  timeZone: "Europe/Paris",
  startDate: "2024-03-31",
  endDate: "2024-04-01",
};
const period = {
  periodStart: "2024-03-30T23:00:00.000Z",
  periodEnd: "2024-03-31T22:00:00.000Z",
  calendar,
};
const key = () => "22222222-2222-4222-8222-222222222222";
const input = { ...period, walletId: session.payerWalletId, requestKey: key() };
const evidence = {
  rule: "ACCOUNT_CALENDAR_V1",
  timeZone: calendar.timeZone,
  timeZoneVersion: 2,
  request: periodRequest,
  startDate: calendar.startDate,
  endDate: calendar.endDate,
};
const resolved = {
  walletId: session.payerWalletId,
  periodStart: period.periodStart,
  periodEnd: period.periodEnd,
  calendarPeriod: evidence,
};
const confirmation: RequestedWalletStatement = {
  documentId: "33333333-3333-4333-8333-333333333333",
  publicReference: `fnd_${"a".repeat(40)}`,
  sourceSnapshotHash: "b".repeat(64),
  status: "GENERATING",
  officiallyIssued: false,
  artifactArchived: false,
};
const response = {
  ...input,
  ...confirmation,
  kind: "WALLET_LEDGER_STATEMENT_V1",
  version: 1,
  calendarPeriod: evidence,
};
const reply =
  (value: unknown, status = 200): typeof fetch =>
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

void test("resolution authenticates, sends only civil intent and preserves server DST bounds", async () => {
  const result = await resolveWalletStatementPeriod(
    session,
    session.payerWalletId,
    periodRequest,
    (url, init) => {
      assert.equal(
        url,
        `https://api.test/v1/financial-documents/me/wallets/${session.payerWalletId}/statement-periods/resolve`,
      );
      assert.ok(init);
      assert.equal(init.method, "POST");
      assert.equal(init.redirect, "error");
      assert.equal(new Headers(init.headers).get("authorization"), `Bearer ${session.accessToken}`);
      assert.ok(typeof init.body === "string");
      assert.deepEqual(JSON.parse(init.body), periodRequest);
      return Promise.resolve(new Response(JSON.stringify({ ...resolved, lines: ["private"] })));
    },
  );
  assert.deepEqual(result, period);
  assert.equal((Date.parse(result.periodEnd) - Date.parse(result.periodStart)) / 3600000, 23);
  assert.equal(Object.isFrozen(result.calendar.period), true);
  assert.equal(Object.hasOwn(result, "lines"), false);
});
void test("creation sends version and civil intent without extra timezone overrides in the DTO", async () => {
  const result = await requestWalletStatement(session, input, (_url, init) => {
    assert.ok(init && typeof init.body === "string");
    assert.deepEqual(JSON.parse(init.body), {
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
      requestKey: key(),
      calendar: { expectedVersion: 2, period: periodRequest },
    });
    return Promise.resolve(new Response(JSON.stringify(response)));
  });
  assert.deepEqual(result, confirmation);
});
void test("creation refuses changed calendar evidence and unexpected calendar claims on legacy requests", async () => {
  for (const patch of [
    { timeZoneVersion: 3 },
    { timeZone: "America/New_York" },
    { rule: "OTHER" },
    { request: { ...periodRequest, anchorDate: "2024-04-01" } },
    { startDate: "2024-03-30" },
  ])
    await assert.rejects(
      requestWalletStatement(
        session,
        input,
        reply({ ...response, calendarPeriod: { ...evidence, ...patch } }),
      ),
    );
  await assert.rejects(
    requestWalletStatement(session, input, reply({ ...response, calendarPeriod: undefined })),
  );
  await assert.rejects(
    requestWalletStatement(
      session,
      {
        walletId: input.walletId,
        requestKey: key(),
        periodStart: period.periodStart,
        periodEnd: period.periodEnd,
      },
      reply(response),
    ),
  );
});
void test("calendar input is deeply copied and invalid dates, mixed types and revisions fail closed", () => {
  const copied = prepareWalletStatementRequest(input);
  assert.ok(copied.calendar);
  assert.notEqual(copied.calendar, calendar);
  assert.notEqual(copied.calendar.period, periodRequest);
  assert.equal(Object.isFrozen(copied.calendar), true);
  for (const value of [
    { ...calendar, expectedVersion: 0 },
    { ...calendar, timeZone: "local" },
    { ...calendar, startDate: "2024-02-30" },
    { ...calendar, endDate: "2024-04-02" },
  ])
    assert.throws(() => parseAccountStatementCalendar(value));
  for (const value of [
    { type: "UNKNOWN" },
    { type: "DAY", anchorDate: "2024-02-30" },
    { type: "DAY", anchorDate: "2024-03-31", startDate: "2024-03-31" },
    { type: "CUSTOM_RANGE", startDate: "2024-03-31", endDate: "2024-03-31" },
  ])
    assert.throws(() => prepareStatementCalendarRequest(value));
});
void test("resolution rejects wrong wallet, changed intent, malformed and future bounds", async () => {
  for (const value of [
    { ...resolved, walletId: confirmation.documentId },
    {
      ...resolved,
      calendarPeriod: { ...evidence, request: { type: "MONTH", anchorDate: "2024-03-31" } },
    },
    { ...resolved, periodStart: "invalid" },
    { ...resolved, periodEnd: "2099-01-01T00:00:00.000Z" },
    { ...resolved, periodEnd: period.periodStart },
  ])
    await assert.rejects(
      resolveWalletStatementPeriod(session, session.payerWalletId, periodRequest, reply(value)),
    );
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(new Response(JSON.stringify(resolved)));
  };
  await assert.rejects(
    resolveWalletStatementPeriod(
      { ...session, apiBaseUrl: "http://remote.test" },
      session.payerWalletId,
      periodRequest,
      fetcher,
    ),
  );
  await assert.rejects(resolveWalletStatementPeriod(session, "../outside", periodRequest, fetcher));
  assert.equal(calls, 0);
});
void test("resolution errors hide server details and stalled bodies have a deadline", async () => {
  for (const status of [400, 401, 403, 404, 409, 500])
    await assert.rejects(
      resolveWalletStatementPeriod(
        session,
        session.payerWalletId,
        periodRequest,
        reply({ message: "private-error" }, status),
      ),
      (error: Error) => !error.message.includes("private-error"),
    );
  const stalled = (() =>
    Promise.resolve({
      ok: true,
      json: () =>
        new Promise<unknown>(() => {
          /* Stalled transport. */
        }),
    } as Response)) as typeof fetch;
  await assert.rejects(
    resolveWalletStatementPeriod(session, session.payerWalletId, periodRequest, stalled, 10),
    { name: "DocumentRequestTimeoutError" },
  );
});
void test("calendar intent survives uncertain creation and restart without resolving a new policy", async () => {
  const { store, raw } = memory(),
    intents: WalletStatementRequest[] = [];
  const send: typeof requestWalletStatement = (_session, intent) => {
    intents.push(intent);
    return intents.length === 1
      ? Promise.reject(new Error("uncertain"))
      : Promise.resolve(confirmation);
  };
  await assert.rejects(createWalletStatementRequestFlow(session, store, key, send).submit(period));
  assert.ok(raw()?.includes("Europe/Paris"));
  assert.ok(!raw()?.includes(session.accessToken));
  const flow = createWalletStatementRequestFlow(
    { ...session, accessToken: "refreshed" },
    store,
    () => {
      throw new Error("No new key");
    },
    send,
  );
  const saved = await flow.restore();
  assert.deepEqual(saved?.period, period);
  assert.ok(saved);
  assert.deepEqual(await flow.reconcile(), confirmation);
  assert.deepEqual(intents[0], intents[1]);
  assert.deepEqual((await flow.restore())?.period, period);
});
void test("same UTC bounds cannot hide a changed calendar revision, zone or conversion to legacy", async () => {
  const { store } = memory();
  const flow = createWalletStatementRequestFlow(session, store, key, () =>
    Promise.resolve(confirmation),
  );
  await flow.submit(period);
  await assert.rejects(flow.submit({ ...period, calendar: { ...calendar, expectedVersion: 3 } }));
  await assert.rejects(
    flow.submit({ ...period, calendar: { ...calendar, timeZone: "America/New_York" } }),
  );
  await assert.rejects(
    flow.submit({ periodStart: period.periodStart, periodEnd: period.periodEnd }),
  );
});
void test("corrupt stored calendar evidence is retained, never stripped and resent as legacy", async () => {
  const { store, raw } = memory();
  await createWalletStatementRequestFlow(session, store, key, () =>
    Promise.resolve(confirmation),
  ).submit(period);
  const original = raw();
  assert.ok(original);
  const corrupt = original.replace('"expectedVersion":2', '"expectedVersion":0');
  await store.write(corrupt);
  await assert.rejects(createWalletStatementRequestFlow(session, store, key).restore());
  assert.equal(raw(), corrupt);
});
void test("archival preserves the original account-calendar intent", async () => {
  const { store } = memory();
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    key,
    () => Promise.resolve(confirmation),
    { busy: false },
    (_session, result) => Promise.resolve({ ...result, artifactArchived: true }),
  );
  await flow.submit(period);
  await flow.archive(confirmation.publicReference);
  assert.deepEqual((await flow.restore())?.period, period);
});

void test("all six calendar types retain coherent civil ranges without converting timezone offsets on the phone", () => {
  for (const [type, anchorDate, startDate, endDate] of [
    ["DAY", "2024-02-29", "2024-02-29", "2024-03-01"],
    ["WEEK", "2025-01-01", "2024-12-30", "2025-01-06"],
    ["MONTH", "2024-02-10", "2024-02-01", "2024-03-01"],
    ["QUARTER", "2024-09-30", "2024-07-01", "2024-10-01"],
    ["YEAR", "2024-02-10", "2024-01-01", "2025-01-01"],
  ] as const) {
    assert.equal(
      parseAccountStatementCalendar({
        ...calendar,
        period: { type, anchorDate },
        startDate,
        endDate,
      }).startDate,
      startDate,
    );
  }
  const custom = parseAccountStatementCalendar({
    ...calendar,
    period: { type: "CUSTOM_RANGE", startDate: "2024-02-28", endDate: "2024-03-01" },
    startDate: "2024-02-28",
    endDate: "2024-03-01",
  });
  assert.equal(custom.endDate, "2024-03-01");
});

void test("calendar intent survives a failed confirmation write as well as a definitive HTTP refusal", async () => {
  const { store } = memory();
  let writes = 0;
  const flaky = {
    ...store,
    write: (value: string) =>
      ++writes === 2 ? Promise.reject(new Error("disk full")) : store.write(value),
  };
  await assert.rejects(
    createWalletStatementRequestFlow(session, flaky, key, () =>
      Promise.resolve(confirmation),
    ).submit(period),
  );
  assert.deepEqual(
    (await createWalletStatementRequestFlow(session, store, key).restore())?.period,
    period,
  );
  const refused = createWalletStatementRequestFlow(
    session,
    store,
    () => {
      throw new Error("No replacement key");
    },
    (s, intent) => requestWalletStatement(s, intent, reply({}, 409)),
  );
  await assert.rejects(refused.submit(period));
  assert.deepEqual((await refused.restore())?.period, period);
  await assert.rejects(
    refused.submit({ ...period, calendar: { ...calendar, expectedVersion: 3 } }),
  );
});
