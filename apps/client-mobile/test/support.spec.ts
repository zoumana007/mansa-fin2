import assert from "node:assert/strict";
import test from "node:test";
import type { ClientSession } from "../src/api/client-session";
import {
  createSupportTicket,
  getSupportTicket,
  listSupportTickets,
  replyToSupportTicket,
} from "../src/api/support";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-id",
};

void test("support API uses authenticated self-service routes and server-derived scope", async () => {
  const calls: { body?: unknown; method: string; url: string }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    calls.push({
      method: init?.method ?? "GET",
      url,
      ...(typeof init?.body === "string" ? { body: JSON.parse(init.body) as unknown } : {}),
    });
    const responseBody = url.endsWith("/messages")
      ? { id: "message-id", body: "Précision", createdAt: "2026-09-03T00:00:00Z" }
      : url.endsWith("ticket%2Fid")
        ? { id: "ticket/id", messages: [], version: 1 }
        : init?.method === "POST"
          ? { id: "ticket-id", version: 1 }
          : [];
    return Promise.resolve(
      new Response(JSON.stringify(responseBody), {
        status: init?.method === "POST" ? 201 : 200,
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
  );
  await getSupportTicket(session, "ticket/id", fetcher);
  await replyToSupportTicket(
    session,
    "ticket/id",
    { body: "Précision", expectedVersion: 1 },
    fetcher,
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
