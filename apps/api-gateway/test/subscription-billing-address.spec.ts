import assert from "node:assert/strict";
import test from "node:test";
import { normalizeBillingAddress } from "../src/subscription/billing-address.js";

void test("billing addresses require postal fields and matching country", () => {
  for (const address of [
    {},
    [],
    null,
    { street: " ", city: "Bamako" },
    { street: {}, city: "Bamako" },
    { street: "Rue", city: "Bamako", countryCode: "FR" },
  ]) {
    assert.throws(() => normalizeBillingAddress(address, "ML"));
  }
  assert.deepEqual(normalizeBillingAddress({ street: " Rue test ", city: " Bamako " }, "ML"), {
    street: "Rue test",
    city: "Bamako",
    postalCode: "",
    countryCode: "ML",
  });
});
