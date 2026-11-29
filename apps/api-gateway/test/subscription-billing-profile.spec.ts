import assert from "node:assert/strict";
import test from "node:test";
import { SubscriptionBillingProfileService } from "../src/subscription/subscription-billing-profile.service.js";

void test("billing profile updates distinguish clearing tax ID from leaving it unchanged", async () => {
  const calls: { update: Record<string, unknown>; where: unknown }[] = [];
  const service = new SubscriptionBillingProfileService({
    subscriptionBillingProfile: {
      upsert: (input: { update: Record<string, unknown>; where: unknown }) => {
        calls.push(input);
        return Promise.resolve(input);
      },
    },
  } as never);
  const input = {
    countryCode: "ML",
    legalName: " Client ",
    address: { street: "Rue test", city: "Bamako" },
  };
  await service.saveSelf("authenticated-user", input);
  await service.saveSelf("authenticated-user", { ...input, taxIdentifier: null });
  const [first, second] = calls;
  assert.ok(first && second);
  assert.equal(Object.hasOwn(first.update, "taxIdentifier"), false);
  assert.equal(second.update.taxIdentifier, null);
  assert.deepEqual(second.where, {
    userId_countryCode: { userId: "authenticated-user", countryCode: "ML" },
  });
  assert.equal(second.update.legalName, "Client");
});

void test("invalid billing country and blank names are rejected before database access", () => {
  const service = new SubscriptionBillingProfileService({} as never);
  assert.throws(() => service.getSelf("user", ""), /Invalid billing country/);
  assert.throws(
    () => service.saveSelf("user", { countryCode: "ML", legalName: "  ", address: {} }),
    /Billing name is required/,
  );
});
