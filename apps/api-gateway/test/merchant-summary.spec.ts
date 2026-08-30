import assert from "node:assert/strict";
import test from "node:test";
import { merchantQrSummaryWindowStart } from "../src/merchant/merchant-summary.js";

const now = new Date("2026-08-30T12:00:00.000Z");

void test("merchant QR summaries use rolling server-side windows", () => {
  assert.equal(merchantQrSummaryWindowStart("P7D", now)?.toISOString(), "2026-08-23T12:00:00.000Z");
  assert.equal(
    merchantQrSummaryWindowStart("P30D", now)?.toISOString(),
    "2026-07-31T12:00:00.000Z",
  );
  assert.equal(merchantQrSummaryWindowStart("ALL", now), null);
});
