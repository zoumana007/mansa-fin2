import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { statementCalendarDay } from "../src/api/wallet-statement-calendar";
import { validateWalletStatementPeriod } from "../src/api/wallet-statements";

void test("calendar maps displayed civil dates to explicit UTC midnight without retaining hidden picker hours", () => {
  for (const hour of [0, 12, 23]) {
    const picked = new Date(2026, 2, 29, hour, 30);
    assert.equal(statementCalendarDay(picked.toISOString()), "2026-03-29T00:00:00.000Z");
  }
  assert.throws(() => statementCalendarDay(""));
  assert.throws(() => statementCalendarDay("invalid"));
});

void test("calendar period rejects reversed, future and over-limit ranges before the form freezes intent", () => {
  const now = Date.parse("2026-10-18T12:00:00.000Z");
  assert.doesNotThrow(() => {
    validateWalletStatementPeriod(
      { periodStart: "2026-10-01T00:00:00.000Z", periodEnd: "2026-10-18T00:00:00.000Z" },
      now,
    );
  });
  for (const period of [
    { periodStart: "2026-10-18T00:00:00.000Z", periodEnd: "2026-10-18T00:00:00.000Z" },
    { periodStart: "2026-10-18T00:00:00.000Z", periodEnd: "2026-10-19T00:00:00.000Z" },
    { periodStart: "2025-01-01T00:00:00.000Z", periodEnd: "2026-10-18T00:00:00.000Z" },
  ])
    assert.throws(() => {
      validateWalletStatementPeriod(period, now);
    });
});

void test("existing document screen wires native dates, server resolution, persistent restore and private PDF without automatic submit", () => {
  const screen = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  const panel = readFileSync(
    new URL("../src/components/WalletStatementRequestPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.ok(screen.includes("<WalletStatementRequestPanel"));
  assert.equal((panel.match(/<DateField\b/g) ?? []).length, 2);
  assert.ok(panel.includes("await next.restore()"));
  assert.ok(panel.includes("await resolveWalletStatementPeriod("));
  assert.ok(panel.includes('"Vérifier la période"'));
  assert.ok(panel.includes("await flow.submit(requested)"));
  assert.ok(
    panel.indexOf("validateWalletStatementPeriod(requested)") <
      panel.indexOf("setPeriod(requested)"),
  );
  assert.match(
    panel,
    /downloadAndShareWalletStatementPdf\(\s*session,\s*confirmed\.publicReference,\s*\(\) => epoch\.current === current,/,
  );
  assert.ok(panel.includes("epoch.current !== current"));
  assert.match(panel, /date de fin\s+exclue/);
});
