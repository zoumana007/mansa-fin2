import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  STATEMENT_PERIOD_CHOICES,
  prepareStatementCalendarSelection,
  describeWalletStatementPeriod,
} from "../src/api/wallet-statement-selection";
import { resolveWalletStatementPeriod } from "../src/api/wallet-statement-periods";
import { createWalletStatementRequestFlow } from "../src/services/wallet-statement-request-flow";

const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "fixture-token",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const key = () => "22222222-2222-4222-8222-222222222222";
const picked = (year: number, month: number, day: number, hour = 12) =>
  new Date(year, month - 1, day, hour).toISOString();

void test("all six visible choices map selected local calendar days to civil requests, not account UTC bounds", () => {
  assert.deepEqual(
    STATEMENT_PERIOD_CHOICES.map((choice) => choice.type),
    ["DAY", "WEEK", "MONTH", "QUARTER", "YEAR", "CUSTOM_RANGE"],
  );
  for (const hour of [0, 12, 23]) {
    for (const { type } of STATEMENT_PERIOD_CHOICES) {
      const request = prepareStatementCalendarSelection(
        type,
        picked(2024, 3, 31, hour),
        picked(2024, 4, 1, hour),
      );
      assert.deepEqual(
        request,
        type === "CUSTOM_RANGE"
          ? { type, startDate: "2024-03-31", endDate: "2024-04-01" }
          : { type, anchorDate: "2024-03-31" },
      );
      assert.ok(Object.isFrozen(request));
    }
  }
});

void test("custom bounds must be ordered and selected; presets need only their anchor date", () => {
  for (const [start, end] of [
    ["", ""],
    ["bad", picked(2024, 4, 1)],
    [picked(2024, 4, 1), ""],
    [picked(2024, 4, 1), picked(2024, 3, 31)],
    [picked(2024, 3, 31), picked(2024, 3, 31)],
  ])
    assert.throws(() => prepareStatementCalendarSelection("CUSTOM_RANGE", start ?? "", end ?? ""));
  assert.deepEqual(prepareStatementCalendarSelection("MONTH", picked(2024, 2, 29), ""), {
    type: "MONTH",
    anchorDate: "2024-02-29",
  });
});

void test("display keeps account civil dates and zone distinct from exact historical UTC evidence", () => {
  const period = { periodStart: "2024-03-30T23:00:00.000Z", periodEnd: "2024-03-31T22:00:00.000Z" };
  assert.match(
    describeWalletStatementPeriod(period),
    /Période UTC enregistrée.*2024-03-30T23:00:00.000Z/,
  );
  assert.equal(
    describeWalletStatementPeriod({
      ...period,
      calendar: {
        expectedVersion: 2,
        period: { type: "DAY", anchorDate: "2024-03-31" },
        timeZone: "Europe/Paris",
        startDate: "2024-03-31",
        endDate: "2024-04-01",
      },
    }),
    "Du 31/03/2024 au 01/04/2024 (fin exclue) · Europe/Paris",
  );
});

void test("server-verified preview creates no key; explicit creation persists and replays its 23-hour interval", async () => {
  const request = prepareStatementCalendarSelection("DAY", picked(2024, 3, 31), "");
  const resolved = await resolveWalletStatementPeriod(session, session.payerWalletId, request, () =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          walletId: session.payerWalletId,
          periodStart: "2024-03-30T23:00:00.000Z",
          periodEnd: "2024-03-31T22:00:00.000Z",
          calendarPeriod: {
            rule: "ACCOUNT_CALENDAR_V1",
            timeZone: "Europe/Paris",
            timeZoneVersion: 2,
            request,
            startDate: "2024-03-31",
            endDate: "2024-04-01",
          },
        }),
      ),
    ),
  );
  let raw: string | null = null;
  let keys = 0;
  const intents: unknown[] = [];
  const store = {
    read: () => Promise.resolve(raw),
    write: (value: string) => {
      raw = value;
      return Promise.resolve();
    },
    remove: () => {
      raw = null;
      return Promise.resolve();
    },
  };
  const confirmation = {
    publicReference: `fnd_${"a".repeat(40)}`,
    sourceSnapshotHash: "b".repeat(64),
    status: "GENERATING" as const,
    officiallyIssued: false as const,
    artifactArchived: false,
  };
  const flow = createWalletStatementRequestFlow(
    session,
    store,
    () => {
      keys++;
      return key();
    },
    (_session, intent) => {
      intents.push(intent);
      return intents.length === 1
        ? Promise.reject(new Error("lost response"))
        : Promise.resolve(confirmation);
    },
  );
  assert.equal(keys, 0);
  assert.equal(await flow.restore(), null);
  await assert.rejects(flow.submit(resolved));
  assert.equal(keys, 1);
  assert.ok(raw);
  assert.deepEqual((await flow.restore())?.period, resolved);
  assert.deepEqual(await flow.reconcile(), confirmation);
  assert.deepEqual(intents[0], intents[1]);
  assert.equal(keys, 1);
  assert.equal(Date.parse(resolved.periodEnd) - Date.parse(resolved.periodStart), 23 * 3600000);
});

void test("selection UI is accessible, previews explicitly and never resolves a saved request during restoration", () => {
  const source = readFileSync(
    new URL("../src/components/WalletStatementRequestPanel.tsx", import.meta.url),
    "utf8",
  );
  for (const fragment of [
    'accessibilityRole="radiogroup"',
    'accessibilityRole="radio"',
    "selected: periodType === choice.type",
    "describeWalletStatementPeriod(preview)",
    "describeWalletStatementPeriod(period)",
    "setPreview(null)",
    "setPeriod(saved?.period ?? null)",
    'action === "resolve"',
    "epoch.current === current",
    "operation.current",
    "Semaine du lundi au lundi",
    '"Vérifier la période"',
  ])
    assert.ok(source.includes(fragment), fragment);
  for (const effect of source.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\}, \[/g))
    assert.ok(!effect[1]?.includes("resolveWalletStatementPeriod("));
});
