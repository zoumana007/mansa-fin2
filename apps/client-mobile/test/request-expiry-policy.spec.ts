import assert from "node:assert/strict";
import test from "node:test";
import { formatRequestDuration, getRequestExpiryPolicy } from "../src/api/request-expiry-policy";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "fixture",
  payerWalletId: "wallet",
};

void test("the client reads both published durations without exposing administrative metadata", async () => {
  assert.deepEqual(
    await getRequestExpiryPolicy(session, (url, init) => {
      assert.equal(url, "https://api.mansa.test/v1/transfers/request-expiry-policy/me");
      assert.equal(init?.cache, "no-store");
      assert.equal(init.method, "GET");
      return Promise.resolve(
        Response.json({ requestDays: 10, shareDays: 30, ignored: "metadata" }),
      );
    }),
    { requestDays: 10, shareDays: 30 },
  );
  assert.equal(formatRequestDuration(1), "1 jour");
  assert.equal(formatRequestDuration(10), "10 jours");
});

void test("unavailable or invalid policy cannot be presented as a verified expiry", async () => {
  for (const raw of [
    null,
    { requestDays: 0, shareDays: 30 },
    { requestDays: 7, shareDays: 91 },
    { requestDays: "7", shareDays: 30 },
    { requestDays: 7.5, shareDays: 30 },
  ])
    await assert.rejects(
      getRequestExpiryPolicy(session, () => Promise.resolve(Response.json(raw))),
      /non confirmées/u,
    );
});

void test("reminders use the published policy, including disabled, without assuming default values", async () => {
  const read = (reminderLimit: number, reminderCooldownHours: number) =>
    getRequestExpiryPolicy(session, () =>
      Promise.resolve(
        Response.json({
          requestDays: 7,
          shareDays: 30,
          reminderLimit,
          reminderCooldownHours,
        }),
      ),
    );
  assert.deepEqual((await read(0, 48)).reminderPolicy, { limit: 0, cooldownHours: 48 });
  assert.deepEqual((await read(4, 2)).reminderPolicy, { limit: 4, cooldownHours: 2 });
  assert.equal((await read(11, 48)).reminderPolicy, undefined);
});
