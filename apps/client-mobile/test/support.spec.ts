import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  createSupportTicket,
  getSupportTicket,
  listSupportTickets,
  openScheduledSupportTicket,
  replyToSupportTicket,
} from "../src/api/support";

void test("scheduled support uses the occurrence only; live context is read from the same dossier", async () => {
  const runId = "11111111-1111-4111-8111-111111111111";
  const id = "22222222-2222-4222-8222-222222222222";
  const publicReference = `sup_${"a".repeat(32)}`;
  const opened = await openScheduledSupportTicket(session, runId, (url, init) => {
    assert.equal(url, `https://api.mansa.test/v1/support/tickets/me/scheduled-runs/${runId}`);
    assert.equal(init?.method, "POST");
    assert.equal(init.body, undefined);
    return Promise.resolve(Response.json({ id, publicReference }));
  });
  assert.deepEqual(opened, { id, publicReference });
  const scheduledContext = {
    scheduleReference: `str_${"b".repeat(32)}`,
    scheduledAt: ticket.createdAt,
    result: "UNKNOWN",
    paused: true,
  };
  const detail = await getSupportTicket(session, id, () =>
    Promise.resolve(
      Response.json({
        ...ticket,
        id,
        publicReference,
        scheduledContext,
        messages: [],
      }),
    ),
  );
  assert.deepEqual(detail.scheduledContext, scheduledContext);
  await assert.rejects(
    getSupportTicket(session, id, () =>
      Promise.resolve(
        Response.json({
          ...ticket,
          id,
          scheduledContext: { ...scheduledContext, result: "CUSTOM" },
          messages: [],
        }),
      ),
    ),
  );
});

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};
const ticket = {
  id: "ticket/id",
  version: 1,
  publicReference: "SUP-1",
  productCode: "mansa.client",
  categoryCode: "payment",
  subject: "Paiement bloqué",
  description: "Le paiement reste en attente.",
  priority: "NORMAL",
  status: "OPEN",
  createdAt: "2026-09-03T00:00:00Z",
  updatedAt: "2026-09-03T00:00:00Z",
};

void test("support API uses authenticated self-service routes and server-derived scope", async () => {
  const calls: { body?: unknown; method: string; url: string }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.ok(init);
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer access-token");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.ok(init.signal?.aborted === false);
    assert.equal(
      new Headers(init.headers).get("idempotency-key"),
      init.method === "POST" ? "stable-attempt-key" : null,
    );
    calls.push({
      method: init.method ?? "GET",
      url,
      ...(typeof init.body === "string" ? { body: JSON.parse(init.body) as unknown } : {}),
    });
    const responseBody = url.endsWith("/messages")
      ? { id: "message-id", body: "Précision", createdAt: "2026-09-03T00:00:00Z" }
      : url.endsWith("ticket%2Fid")
        ? { ...ticket, messages: [] }
        : init.method === "POST"
          ? ticket
          : [];
    return Promise.resolve(
      new Response(JSON.stringify(responseBody), {
        status: init.method === "POST" ? 201 : 200,
        headers: { "content-type": "application/json" },
      }),
    );
  }) as typeof fetch;

  await listSupportTickets(session, fetcher);
  await createSupportTicket(
    session,
    {
      categoryCode: "payment",
      subject: "Paiement bloqué",
      description: "Le paiement reste en attente.",
      priority: "NORMAL",
      correlationId: "MANSA-123",
    },
    fetcher,
    "stable-attempt-key",
  );
  await getSupportTicket(session, "ticket/id", fetcher);
  await replyToSupportTicket(
    session,
    "ticket/id",
    { body: "Précision", expectedVersion: 1 },
    fetcher,
    "stable-attempt-key",
  );

  assert.deepEqual(calls, [
    { method: "GET", url: "https://api.mansa.test/v1/support/tickets/me" },
    {
      method: "POST",
      url: "https://api.mansa.test/v1/support/tickets/me",
      body: {
        productCode: "mansa.client",
        categoryCode: "payment",
        subject: "Paiement bloqué",
        description: "Le paiement reste en attente.",
        priority: "NORMAL",
        correlationId: "MANSA-123",
      },
    },
    { method: "GET", url: "https://api.mansa.test/v1/support/tickets/me/ticket%2Fid" },
    {
      method: "POST",
      url: "https://api.mansa.test/v1/support/tickets/me/ticket%2Fid/messages",
      body: { body: "Précision", expectedVersion: 1 },
    },
  ]);
  assert.equal("countryCode" in (calls[1]?.body as object), false);
  assert.equal("environment" in (calls[1]?.body as object), false);
});

void test("support refuses insecure destinations, malformed success and cross-ticket detail", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(Response.json({ ...ticket, messages: [] }));
  };
  await assert.rejects(
    listSupportTickets({ ...session, apiBaseUrl: "http://api.mansa.test" }, fetcher),
  );
  assert.equal(calls, 0);
  await assert.rejects(listSupportTickets(session, fetcher));
  await assert.rejects(getSupportTicket(session, "another-ticket", fetcher));
});

void test("support preserves conflict status without publishing raw backend messages", async () => {
  await assert.rejects(
    replyToSupportTicket(session, "ticket-id", { body: "Bonjour", expectedVersion: 1 }, () =>
      Promise.resolve(Response.json({ message: "private internal details" }, { status: 409 })),
    ),
    { status: 409, message: "La demande a changé. Actualisez-la avant de répondre." },
  );
});
