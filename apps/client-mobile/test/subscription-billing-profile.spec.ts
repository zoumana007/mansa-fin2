import assert from "node:assert/strict";
import test from "node:test";
import {
  getSubscriptionBillingProfile,
  saveSubscriptionBillingProfile,
} from "../src/api/subscription-billing-profile";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture-token",
  payerWalletId: "wallet",
};
const input = { countryCode: "ML", legalName: "Exemple", address: {} };
const reply =
  (body: string | null, status = 200): typeof fetch =>
  () =>
    Promise.resolve(new Response(body, { status }));

void test("a first billing profile can be absent, but an empty save is not confirmed", async () => {
  for (const body of [null, "null"]) {
    assert.equal(await getSubscriptionBillingProfile(session, "ML", undefined, reply(body)), null);
    await assert.rejects(saveSubscriptionBillingProfile(session, input, reply(body)), /invalide/);
  }
});

void test("billing profile verifies the country and response shape before confirming", async () => {
  const profile = { ...input, active: true, taxIdentifier: null };
  assert.deepEqual(
    await saveSubscriptionBillingProfile(session, input, reply(JSON.stringify(profile))),
    profile,
  );
  for (const payload of [
    { ...profile, countryCode: "FR" },
    { ...profile, address: null },
  ]) {
    await assert.rejects(
      getSubscriptionBillingProfile(session, "ML", undefined, reply(JSON.stringify(payload))),
      /invalide/,
    );
  }
  await assert.rejects(
    getSubscriptionBillingProfile(session, "ML", undefined, reply("internal detail", 503)),
    { message: "Le profil de facturation est indisponible." },
  );
});

void test("billing reads forward cancellation and prevent redirects and caching", async () => {
  const controller = new AbortController();
  await getSubscriptionBillingProfile(session, "ML", controller.signal, (url, options) => {
    assert.equal(url, "https://api.mansa.test/v1/subscriptions/billing-profile?countryCode=ML");
    assert.ok(options);
    assert.ok(options.signal);
    assert.equal(options.signal.aborted, false);
    controller.abort();
    assert.equal(options.signal.aborted, true);
    assert.equal(options.redirect, "error");
    assert.equal(options.cache, "no-store");
    return Promise.resolve(new Response(null));
  });
});

void test("billing deadlines cover both stalled headers and stalled save confirmations", async () => {
  const stall: typeof fetch = () =>
    new Promise(() => {
      // Simule un transport qui ne renvoie jamais les en-têtes.
    });
  await assert.rejects(getSubscriptionBillingProfile(session, "ML", undefined, stall, 5), {
    name: "DocumentRequestTimeoutError",
  });
  const stallBody: typeof fetch = () =>
    Promise.resolve(new Response(new ReadableStream<Uint8Array>()));
  await assert.rejects(saveSubscriptionBillingProfile(session, input, stallBody, 5), {
    name: "DocumentRequestTimeoutError",
  });
});
