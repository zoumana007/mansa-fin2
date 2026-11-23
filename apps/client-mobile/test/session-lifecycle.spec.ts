import assert from "node:assert/strict";
import test from "node:test";
import { AuthApiError } from "../src/api/auth.js";
import type { PersistedClientSession } from "../src/api/client-session.js";
import { createSessionLifecycle } from "../src/services/session-lifecycle.js";

const initial: PersistedClientSession = {
  apiBaseUrl: "https://api.mansa.test",
  payerWalletId: "wallet-a",
  accessToken: "access-a",
  refreshToken: "refresh-a",
  accessTokenExpiresAt: "2027-01-01T00:00:00.000Z",
};
const renewed = { ...initial, refreshToken: "refresh-b", accessToken: "access-b" };

void test("Restore publishes the stored session and concurrent refresh callers share one rotation", async () => {
  const published: (PersistedClientSession | null)[] = [];
  let saved: PersistedClientSession | null = null;
  let refreshCalls = 0;
  const lifecycle = createSessionLifecycle(
    {
      load: () => Promise.resolve(initial),
      save: (session) => {
        saved = session;
        return Promise.resolve();
      },
      clear: () => Promise.resolve(),
      renew: () => {
        refreshCalls++;
        return Promise.resolve(renewed);
      },
      revoke: () => Promise.resolve(),
    },
    (session) => {
      published.push(session);
    },
  );
  await lifecycle.restore(initial.apiBaseUrl);
  await Promise.all([lifecycle.renew(initial), lifecycle.renew(initial)]);
  assert.equal(refreshCalls, 1);
  assert.deepEqual(published, [initial, renewed]);
  assert.deepEqual(saved, renewed);
});

void test("Sign-out discards a late rotation and revokes its replacement token", async () => {
  const signal = Promise.withResolvers<PersistedClientSession>();
  const published: (PersistedClientSession | null)[] = [];
  const revoked: string[] = [];
  const lifecycle = createSessionLifecycle(
    {
      load: () => Promise.resolve(initial),
      save: () => {
        assert.fail("Late refresh must not reach secure storage");
      },
      clear: () => Promise.resolve(),
      renew: () => signal.promise,
      revoke: (session) => {
        revoked.push(session.refreshToken);
        return Promise.resolve();
      },
    },
    (session) => {
      published.push(session);
    },
  );
  await lifecycle.restore(initial.apiBaseUrl);
  const renewal = lifecycle.renew(initial);
  await lifecycle.signOut();
  signal.resolve(renewed);
  await renewal;
  assert.deepEqual(published, [initial, null]);
  assert.deepEqual(revoked, ["refresh-a", "refresh-b"]);
});

void test("A definitive renewal refusal clears the stored session", async () => {
  let cleared = false;
  const published: (PersistedClientSession | null)[] = [];
  const lifecycle = createSessionLifecycle(
    {
      load: () => Promise.resolve(initial),
      save: () => Promise.resolve(),
      clear: () => {
        cleared = true;
        return Promise.resolve();
      },
      renew: () => Promise.reject(new AuthApiError("refusé", 401)),
      revoke: () => Promise.resolve(),
    },
    (session) => {
      published.push(session);
    },
  );
  await lifecycle.restore(initial.apiBaseUrl);
  await lifecycle.renew(initial);
  assert.ok(cleared);
  assert.deepEqual(published, [initial, null]);
});
