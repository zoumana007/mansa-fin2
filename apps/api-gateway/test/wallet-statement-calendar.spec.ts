import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveStatementCalendar,
  statementDayStart,
  statementTimeZone,
  validateStoredStatementCalendar,
} from "../src/financial-document/wallet-statement-calendar.js";
import { walletStatementFixture } from "./support/wallet-statement-fixture.js";
import {
  statementHash,
  validateStatement,
} from "../src/financial-document/wallet-statement-policy.js";
import { WalletStatementPeriodController } from "../src/financial-document/wallet-statement-period.controller.js";
import { MFA_REQUIRED_KEY, REQUIRED_PERMISSIONS_KEY } from "../src/security/access.decorators.js";

void test("civil dates resolve with the account zone, not process or device timezone", () => {
  assert.equal(statementDayStart("2024-01-01", "UTC"), "2024-01-01T00:00:00.000Z");
  assert.equal(statementDayStart("2024-01-01", "Africa/Bamako"), "2024-01-01T00:00:00.000Z");
  assert.equal(statementDayStart("2024-01-01", "Asia/Kathmandu"), "2023-12-31T18:15:00.000Z");
  assert.equal(statementDayStart("2024-01-01", "Pacific/Kiritimati"), "2023-12-31T10:00:00.000Z");
});
void test("Paris DST days preserve exact 23/25-hour UTC windows", () => {
  for (const [anchorDate, hours] of [
    ["2024-03-31", 23],
    ["2024-10-27", 25],
  ] as const) {
    const result = resolveStatementCalendar({ type: "DAY", anchorDate }, "Europe/Paris", 3);
    assert.equal((Date.parse(result.periodEnd) - Date.parse(result.periodStart)) / 3600000, hours);
    assert.equal(result.calendarPeriod.timeZoneVersion, 3);
  }
});
void test("midnight gaps, repeated midnight and a wholly skipped day are explicit", () => {
  assert.equal(statementDayStart("2018-11-04", "America/Sao_Paulo"), "2018-11-04T03:00:00.000Z");
  assert.equal(statementDayStart("2024-11-03", "America/Havana"), "2024-11-03T04:00:00.000Z");
  assert.throws(() => statementDayStart("2011-12-30", "Pacific/Apia"), /does not exist/);
});
void test("week/month/quarter/year/custom ranges use civil boundaries and exclusive ends", () => {
  for (const [type, startDate, endDate] of [
    ["WEEK", "2024-12-30", "2025-01-06"],
    ["MONTH", "2025-01-01", "2025-02-01"],
    ["QUARTER", "2025-01-01", "2025-04-01"],
    ["YEAR", "2025-01-01", "2026-01-01"],
  ] as const) {
    const result = resolveStatementCalendar({ type, anchorDate: "2025-01-01" }, "UTC", 1);
    assert.equal(result.calendarPeriod.startDate, startDate);
    assert.equal(result.calendarPeriod.endDate, endDate);
  }
  const leap = resolveStatementCalendar({ type: "MONTH", anchorDate: "2024-02-10" }, "UTC", 1);
  assert.equal((Date.parse(leap.periodEnd) - Date.parse(leap.periodStart)) / 86400000, 29);
  assert.equal(
    resolveStatementCalendar(
      { type: "CUSTOM_RANGE", startDate: "2024-01-01", endDate: "2024-01-02" },
      "UTC",
      1,
    ).periodEnd,
    "2024-01-02T00:00:00.000Z",
  );
});
void test("invalid dates, unsupported zones, mixed requests and empty ranges fail closed", () => {
  for (const value of ["2024-02-30", "2024-1-1", "2024-01-01T00:00:00Z", "1899-01-01"])
    assert.throws(() => statementDayStart(value, "UTC"));
  for (const zone of ["", "local", "+02:00", "Europe/Unknown"])
    assert.throws(() => statementTimeZone(zone));
  for (const request of [
    { type: "DAY" as const },
    { type: "DAY" as const, anchorDate: "2024-01-01", startDate: "2024-01-01" },
    { type: "CUSTOM_RANGE" as const, startDate: "2024-01-01", endDate: "2024-01-01" },
  ])
    assert.throws(() => resolveStatementCalendar(request, "UTC", 1));
});
void test("legacy snapshots are unchanged; frozen calendar evidence never resolves the current zone again", () => {
  const snapshot = walletStatementFixture(0),
    hash = statementHash(snapshot);
  assert.deepEqual(validateStatement(snapshot, hash), snapshot);
  const evidence = resolveStatementCalendar(
    { type: "MONTH", anchorDate: "2024-01-01" },
    "Europe/Paris",
    2,
  ).calendarPeriod;
  validateStoredStatementCalendar(evidence);
  // Structural historical validation does not ask Intl to re-resolve historical aliases/rules.
  validateStoredStatementCalendar({ ...evidence, timeZone: "Historical/Frozen_Alias" });
  for (const patch of [{ timeZoneVersion: 0 }, { rule: "changed" }, { startDate: "2024-02-30" }])
    assert.throws(() => {
      validateStoredStatementCalendar({ ...evidence, ...patch });
    });
});
void test("Control policy update requires dedicated permission and MFA; resolution is self scoped", () => {
  assert.equal(Reflect.getMetadata(MFA_REQUIRED_KEY, WalletStatementPeriodController), true);
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      Reflect.get(WalletStatementPeriodController.prototype, "get"),
    ),
    ["statement.period.manage"],
  );
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      Reflect.get(WalletStatementPeriodController.prototype, "configure"),
    ),
    ["statement.period.manage"],
  );
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      Reflect.get(WalletStatementPeriodController.prototype, "resolve"),
    ),
    ["statement.generate.self"],
  );
});
