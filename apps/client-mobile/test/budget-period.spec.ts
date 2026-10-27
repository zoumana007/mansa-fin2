import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import {
  calendarBudgetPeriod,
  changeBudgetPeriodDate,
  selectBudgetPeriod,
} from "../src/utils/budget-period";
import { createBudgetCreationFlow } from "../src/services/budget-creation-flow";

const anchor = new Date(2028, 1, 29, 16, 35).toISOString();
const local = (iso: string) => {
  const d = new Date(iso);
  return [
    d.getFullYear(),
    d.getMonth() + 1,
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
    d.getMilliseconds(),
  ];
};
void test("calendar periods include whole local days, leap February and a Monday to Sunday week", () => {
  const month = calendarBudgetPeriod("MONTH", anchor);
  assert.deepEqual(local(month.periodStart), [2028, 2, 1, 0, 0, 0, 0]);
  assert.deepEqual(local(month.periodEnd), [2028, 2, 29, 23, 59, 59, 999]);
  const quarter = calendarBudgetPeriod("QUARTER", anchor);
  assert.deepEqual(local(quarter.periodStart), [2028, 1, 1, 0, 0, 0, 0]);
  assert.deepEqual(local(quarter.periodEnd), [2028, 3, 31, 23, 59, 59, 999]);
  const week = calendarBudgetPeriod("WEEK", anchor);
  assert.deepEqual(local(week.periodStart), [2028, 2, 28, 0, 0, 0, 0]);
  assert.deepEqual(local(week.periodEnd), [2028, 3, 5, 23, 59, 59, 999]);
});
void test("adjacent inclusive periods never overlap, including year transitions", () => {
  for (const kind of ["WEEK", "MONTH", "QUARTER"] as const) {
    const a = calendarBudgetPeriod(kind, new Date(2027, 11, 31, 12).toISOString());
    const next = new Date(new Date(a.periodEnd).getTime() + 1).toISOString();
    const b = calendarBudgetPeriod(kind, next);
    assert.equal(b.periodStart, next);
    assert.ok(new Date(a.periodEnd) < new Date(b.periodStart));
    assert.ok(new Date(b.periodEnd) > new Date(b.periodStart));
  }
});
void test("all months and quarters have calendar boundaries, including common February and month ends", () => {
  for (const year of [2027, 2028, 2100]) {
    for (let month = 0; month < 12; month++) {
      const anchor = new Date(year, month + 1, 0, 12).toISOString();
      const period = calendarBudgetPeriod("MONTH", anchor);
      assert.deepEqual(local(period.periodStart), [year, month + 1, 1, 0, 0, 0, 0]);
      assert.deepEqual(local(period.periodEnd), [
        year,
        month + 1,
        new Date(year, month + 1, 0).getDate(),
        23,
        59,
        59,
        999,
      ]);
      const quarter = calendarBudgetPeriod("QUARTER", anchor);
      const firstMonth = Math.floor(month / 3) * 3;
      assert.deepEqual(local(quarter.periodStart), [year, firstMonth + 1, 1, 0, 0, 0, 0]);
      assert.deepEqual(local(quarter.periodEnd), [
        year,
        firstMonth + 3,
        new Date(year, firstMonth + 3, 0).getDate(),
        23,
        59,
        59,
        999,
      ]);
    }
  }
  for (let day = 4; day <= 10; day++) {
    const week = calendarBudgetPeriod("WEEK", new Date(2027, 0, day, 12).toISOString());
    assert.deepEqual(local(week.periodStart), [2027, 1, 4, 0, 0, 0, 0]);
    assert.deepEqual(local(week.periodEnd), [2027, 1, 10, 23, 59, 59, 999]);
  }
});
void test("period selection retains its anchor, custom edits retain full days and do not mutate the previous draft", () => {
  const month = calendarBudgetPeriod("MONTH", anchor);
  const week = selectBudgetPeriod(month, "WEEK");
  assert.equal(week.anchor, anchor);
  assert.deepEqual(week, calendarBudgetPeriod("WEEK", anchor));
  const custom = selectBudgetPeriod(week, "CUSTOM");
  assert.equal(custom.periodStart, week.periodStart);
  const edited = changeBudgetPeriodDate(custom, "end", new Date(2028, 4, 10, 3).toISOString());
  assert.deepEqual(local(edited.periodEnd), [2028, 5, 10, 23, 59, 59, 999]);
  assert.equal(custom.periodEnd, week.periodEnd);
  const start = changeBudgetPeriodDate(edited, "start", new Date(2028, 4, 10, 15).toISOString());
  assert.deepEqual(local(start.periodStart), [2028, 5, 10, 0, 0, 0, 0]);
  assert.ok(new Date(start.periodEnd) > new Date(start.periodStart));
  const moved = changeBudgetPeriodDate(month, "start", new Date(2029, 0, 31, 12).toISOString());
  assert.deepEqual(local(moved.periodEnd), [2029, 1, 31, 23, 59, 59, 999]);
  assert.throws(() => changeBudgetPeriodDate(month, "end", anchor));
  for (const value of ["", "invalid", "9999999999", "+010000-01-01T00:00:00Z"])
    assert.throws(() => calendarBudgetPeriod("MONTH", value));
});
void test("calendar arithmetic respects DST rather than adding fixed 24-hour days", () => {
  const moduleUrl = new URL("../src/utils/budget-period.ts", import.meta.url).href;
  const script = `import { calendarBudgetPeriod } from ${JSON.stringify(moduleUrl)};
    const first = calendarBudgetPeriod('WEEK', new Date(2027, 2, 28, 12).toISOString());
    const last = calendarBudgetPeriod('WEEK', new Date(2027, 9, 31, 12).toISOString());
    console.log(JSON.stringify([first, last]));`;
  for (const [zone, hours] of [
    ["Europe/Paris", [167, 169]],
    ["Africa/Bamako", [168, 168]],
    ["Asia/Kolkata", [168, 168]],
  ] as const) {
    const raw = execFileSync(
      process.execPath,
      ["--import", "tsx", "--input-type=module", "-e", script],
      { env: { ...process.env, TZ: zone }, encoding: "utf8", timeout: 30000 },
    );
    const periods = JSON.parse(raw) as { periodStart: string; periodEnd: string }[];
    assert.deepEqual(
      periods.map((p) => (Date.parse(p.periodEnd) - Date.parse(p.periodStart) + 1) / 3600000),
      hours,
    );
  }
});
void test("creation persists calendar boundaries and retries the same exact body after a lost response", async () => {
  const period = calendarBudgetPeriod("QUARTER", anchor);
  let raw: string | null = null;
  const bodies: unknown[] = [];
  let fail = true;
  const session = {
    apiBaseUrl: "https://api.test",
    payerWalletId: "11111111-1111-4111-8111-111111111111",
    accessToken: "private",
  };
  const flow = createBudgetCreationFlow(
    session,
    {
      read: () => Promise.resolve(raw),
      write: (next) => {
        raw = next;
        return Promise.resolve();
      },
      remove: () => {
        raw = null;
        return Promise.resolve();
      },
    },
    () => "22222222-2222-4222-8222-222222222222",
    (body) => {
      bodies.push(body);
      if (fail) return Promise.reject(Error("response lost"));
      return Promise.resolve({ id: "33333333-3333-4333-8333-333333333333" });
    },
  );
  await assert.rejects(
    flow.submit({
      walletId: session.payerWalletId,
      title: "Trimestre",
      scope: "PERIOD",
      currencyCode: "XOF",
      limitAmount: "9007199254740993",
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
    }),
  );
  const saved = await flow.restore();
  assert.equal(saved?.body.periodStart, period.periodStart);
  assert.equal(saved.body.periodEnd, period.periodEnd);
  fail = false;
  await flow.reconcile();
  assert.deepEqual(bodies[0], bodies[1]);
});
void test("budget creation exposes every period with accessible selection and busy guards without automatic renewal", async () => {
  const picker = await readFile(
    new URL("../src/components/BudgetPeriodPicker.tsx", import.meta.url),
    "utf8",
  );
  const screen = await readFile(
    new URL("../src/screens/BudgetsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(picker.includes('accessibilityRole="radio"'));
  assert.ok(picker.includes("selected: value.kind === option.value"));
  assert.ok(picker.includes("disabled={disabled}"));
  assert.ok(
    picker.replace(/\s+/g, " ").includes("Ce budget ne se renouvelle pas automatiquement."),
  );
  assert.ok(screen.includes("<BudgetPeriodPicker"));
  assert.ok(screen.includes("if (!journey.isBusy()) setPeriod(next)"));
});
