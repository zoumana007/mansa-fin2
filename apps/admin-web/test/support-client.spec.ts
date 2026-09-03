import assert from "node:assert/strict";
import test from "node:test";
import {
  listOperatorTickets,
  getOperatorTicket,
  replyOperatorTicket,
} from "../src/support/support-client";
import type { SupportSession } from "../src/support/support-client";

function session(permissions: string[], mfaVerified = true): SupportSession {
  return {
    accessToken: "test-token",
    apiBaseUrl: "https://api.mansa.test/",
    access: {
      authenticated: true,
      mfaVerified,
      permissions: new Set(permissions),
    },
  };
}

void test("support rejects missing permissions or MFA without network calls", async () => {
  const fetcher = (() => {
    assert.fail("Unauthorized network call");
  }) as typeof fetch;
  for (const context of [
    session([]),
    session(["support.operator.read", "support.operator.reply"], false),
  ]) {
    await assert.rejects(listOperatorTickets(context, fetcher));
    await assert.rejects(getOperatorTicket(context, "id", fetcher));
    await assert.rejects(
      replyOperatorTicket(context, "id", { body: "Bonjour", expectedVersion: 1 }, fetcher),
    );
  }
  await assert.rejects(
    replyOperatorTicket(
      session(["support.operator.read"]),
      "id",
      { body: "Bonjour", expectedVersion: 1 },
      fetcher,
    ),
  );
});

void test("support uses uncached authenticated operator routes and versioned replies", async () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((url: string, init?: RequestInit) => {
    calls.push({ url, ...(init === undefined ? {} : { init }) });
    return Promise.resolve(new Response("{}", { status: 200 }));
  }) as typeof fetch;
  const context = session(["support.operator.read", "support.operator.reply"]);
  await listOperatorTickets(context, fetcher);
  await getOperatorTicket(context, "ticket/id", fetcher);
  await replyOperatorTicket(
    context,
    "ticket/id",
    { body: " Bonjour ", expectedVersion: 2 },
    fetcher,
  );
  assert.deepEqual(
    calls.map((call) => call.url),
    [
      "https://api.mansa.test/v1/support/tickets/operations",
      "https://api.mansa.test/v1/support/tickets/operations/ticket%2Fid",
      "https://api.mansa.test/v1/support/tickets/operations/ticket%2Fid/messages",
    ],
  );
  for (const call of calls) {
    assert.equal(call.init?.cache, "no-store");
    assert.equal(new Headers(call.init.headers).get("authorization"), "Bearer test-token");
  }
  assert.equal(calls[2]?.init?.body, JSON.stringify({ body: "Bonjour", expectedVersion: 2 }));
});

void test("support surfaces conflicts without retrying the mutation", async () => {
  let calls = 0;
  const fetcher = (() => {
    calls += 1;
    return Promise.resolve(new Response("{}", { status: 409 }));
  }) as typeof fetch;
  await assert.rejects(
    replyOperatorTicket(
      session(["support.operator.reply"]),
      "id",
      { body: "Bonjour", expectedVersion: 2 },
      fetcher,
    ),
    /Actualisez/,
  );
  assert.equal(calls, 1);
});
