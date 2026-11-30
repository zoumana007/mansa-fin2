import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateSubscriptionTax,
  parseSubscriptionTaxConfiguration,
} from "../src/subscription/subscription-tax-policy.js";

void test("subscription tax preserves an explicit tax-exclusive total", () => {
  assert.deepEqual(
    calculateSubscriptionTax(10_000n, {
      rateBps: 1_800,
      included: false,
      jurisdiction: "ML",
      legalApprovalReference: "legal-2026-01",
    }),
    {
      subtotalAmount: 10_000n,
      taxAmount: 1_800n,
      totalAmount: 11_800n,
      tax: {
        rateBps: 1_800,
        included: false,
        jurisdiction: "ML",
        legalApprovalReference: "legal-2026-01",
      },
    },
  );
});

void test("a tax rule requires a legal approval reference", () => {
  assert.throws(
    () =>
      parseSubscriptionTaxConfiguration({
        rateBps: 1_800,
        included: true,
        jurisdiction: "ML",
        legalApprovalReference: "",
      }),
    /tax configuration/i,
  );
});
