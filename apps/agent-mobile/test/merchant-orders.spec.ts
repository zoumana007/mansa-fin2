import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSession } from "../src/api/agent-session";
import {
  createMerchantOrderFulfillmentProof,
  decideMerchantOrderReturn,
  listMerchantOrderReturns,
  listMerchantOrders,
  nextMerchantOrderLineStatus,
  nextMerchantOrderStatus,
  receiveMerchantOrderReturn,
  requiredMerchantOrderProof,
  reserveMerchantOrderStock,
  transitionMerchantOrderLine,
  transitionMerchantOrder,
} from "../src/api/merchant-orders";

const session = { apiBaseUrl: "https://api.mansa.test", accessToken: "token" } as AgentSession;

void test("MANSA Pro lists only the authenticated merchant orders", async () => {
  let url: RequestInfo | URL = "";
  let headers: HeadersInit | undefined;
  const orders = await listMerchantOrders(session, (input, init) => {
    url = input;
    headers = init?.headers;
    return Promise.resolve(Response.json([]));
  });
  assert.deepEqual(orders, []);
  assert.equal(url, "https://api.mansa.test/v1/merchant/orders");
  assert.equal(new Headers(headers).get("authorization"), "Bearer token");
});

void test("MANSA Pro lists and decides merchant returns without financial fields", async () => {
  let listUrl: RequestInfo | URL = "";
  const returns = await listMerchantOrderReturns(session, (input) => {
    listUrl = input;
    return Promise.resolve(Response.json([]));
  });
  assert.deepEqual(returns, []);
  assert.equal(listUrl, "https://api.mansa.test/v1/merchant/returns");

  let decisionUrl: RequestInfo | URL = "";
  let body = "";
  let headers: HeadersInit | undefined;
  await decideMerchantOrderReturn(
    session,
    { id: "11111111-1111-4111-8111-111111111111", version: 2 },
    "APPROVED",
    "return-decision-22222222-2222-4222-8222-222222222222",
    (input, init) => {
      decisionUrl = input;
      headers = init?.headers;
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ status: "APPROVED", version: 3 }));
    },
  );
  assert.equal(
    decisionUrl,
    "https://api.mansa.test/v1/merchant/returns/11111111-1111-4111-8111-111111111111/decisions",
  );
  assert.equal(
    new Headers(headers).get("idempotency-key"),
    "return-decision-22222222-2222-4222-8222-222222222222",
  );
  assert.match(body, /"targetStatus":"APPROVED"/);
  assert.match(body, /"expectedVersion":2/);
  assert.doesNotMatch(body, /paymentStatus|refundReference|merchantProfileId/);
});

void test("MANSA Pro records partial return receipts with proof and idempotency", async () => {
  let url: RequestInfo | URL = "";
  let body = "";
  let headers: HeadersInit | undefined;
  await receiveMerchantOrderReturn(
    session,
    { id: "11111111-1111-4111-8111-111111111111", version: 4 },
    [{ returnLineId: "22222222-2222-4222-8222-222222222222", quantity: "2" }],
    "RECEIPT-2026-001",
    "return-receipt-33333333-3333-4333-8333-333333333333",
    (input, init) => {
      url = input;
      headers = init?.headers;
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(
        Response.json({ publicReference: "rrc_1", resultingStatus: "PARTIALLY_RECEIVED" }),
      );
    },
  );
  assert.equal(
    url,
    "https://api.mansa.test/v1/merchant/returns/11111111-1111-4111-8111-111111111111/receipts",
  );
  assert.equal(
    new Headers(headers).get("idempotency-key"),
    "return-receipt-33333333-3333-4333-8333-333333333333",
  );
  assert.match(body, /"expectedVersion":4/);
  assert.match(body, /"proofReference":"RECEIPT-2026-001"/);
  assert.match(body, /"quantity":"2"/);
  assert.doesNotMatch(body, /inventoryMovementId|bucket|paymentStatus|refundReference/);
});

void test("MANSA Pro records fulfillment evidence without client-owned status", async () => {
  let body = "";
  let headers: HeadersInit | undefined;
  await createMerchantOrderFulfillmentProof(
    session,
    { id: "11111111-1111-4111-8111-111111111111", version: 7 },
    { kind: "DELIVERY_COMPLETION", method: "OTP", evidenceReference: "482931" },
    "order-proof-22222222-2222-4222-8222-222222222222",
    (_input, init) => {
      headers = init?.headers;
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(
        Response.json({ publicReference: "ofp_1", kind: "DELIVERY_COMPLETION" }),
      );
    },
  );
  assert.equal(
    new Headers(headers).get("idempotency-key"),
    "order-proof-22222222-2222-4222-8222-222222222222",
  );
  assert.match(body, /"expectedOrderVersion":7/);
  assert.match(body, /"evidenceReference":"482931"/);
  assert.doesNotMatch(body, /merchantProfileId|status":"DELIVERED|paymentStatus/);
  assert.equal(requiredMerchantOrderProof("READY", "CLICK_AND_COLLECT"), "PICKUP_HANDOFF");
  assert.equal(
    requiredMerchantOrderProof("IN_DELIVERY", "MERCHANT_DELIVERY"),
    "DELIVERY_COMPLETION",
  );
  assert.equal(requiredMerchantOrderProof("READY", "MERCHANT_DELIVERY"), null);
});

void test("MANSA Pro sends versioned idempotent order transitions without financial fields", async () => {
  let body = "";
  let headers: HeadersInit | undefined;
  await transitionMerchantOrder(
    session,
    { id: "11111111-1111-4111-8111-111111111111", version: 4 },
    "IN_PREPARATION",
    "order-transition-22222222-2222-4222-8222-222222222222",
    (_input, init) => {
      headers = init?.headers;
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(
        Response.json({ orderId: "order", status: "IN_PREPARATION", version: 5 }),
      );
    },
  );
  assert.equal(
    new Headers(headers).get("idempotency-key"),
    "order-transition-22222222-2222-4222-8222-222222222222",
  );
  assert.match(body, /"expectedVersion":4/);
  assert.match(body, /"targetStatus":"IN_PREPARATION"/);
  assert.doesNotMatch(body, /merchantProfileId|organizationId|paymentStatus|totalAmount/);
});

void test("MANSA Pro reserves order stock with a bounded TTL and server-owned tenant", async () => {
  let body = "";
  await reserveMerchantOrderStock(
    session,
    { id: "11111111-1111-4111-8111-111111111111", version: 3 },
    "order-reservation-22222222-2222-4222-8222-222222222222",
    (_input, init) => {
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ publicReference: "res_1", status: "ACTIVE" }));
    },
  );
  assert.match(body, /"expectedOrderVersion":3/);
  assert.match(body, /"ttlSeconds":3600/);
  assert.doesNotMatch(body, /merchantProfileId|locationId|quantity/);
});

void test("MANSA Pro follows pickup and delivery fulfillment routes", () => {
  assert.equal(nextMerchantOrderStatus("READY", "CLICK_AND_COLLECT"), "FULFILLED");
  assert.equal(nextMerchantOrderStatus("READY", "MERCHANT_DELIVERY"), "IN_DELIVERY");
  assert.equal(nextMerchantOrderStatus("IN_DELIVERY", "MERCHANT_DELIVERY"), "DELIVERED");
  assert.equal(nextMerchantOrderStatus("COMPLETED", "CLICK_AND_COLLECT"), null);
});

void test("MANSA Pro prepares order lines with versioned idempotent commands", async () => {
  let url: RequestInfo | URL = "";
  let body = "";
  let headers: HeadersInit | undefined;
  await transitionMerchantOrderLine(
    session,
    "11111111-1111-4111-8111-111111111111",
    { id: "22222222-2222-4222-8222-222222222222", version: 2 },
    "READY",
    "order-line-33333333-3333-4333-8333-333333333333",
    (input, init) => {
      url = input;
      headers = init?.headers;
      if (typeof init?.body === "string") body = init.body;
      return Promise.resolve(Response.json({ orderLineId: "line", status: "READY", version: 3 }));
    },
  );
  assert.equal(
    url,
    "https://api.mansa.test/v1/merchant/orders/11111111-1111-4111-8111-111111111111/lines/22222222-2222-4222-8222-222222222222/preparation-transitions",
  );
  assert.equal(
    new Headers(headers).get("idempotency-key"),
    "order-line-33333333-3333-4333-8333-333333333333",
  );
  assert.match(body, /"expectedVersion":2/);
  assert.match(body, /"targetStatus":"READY"/);
  assert.doesNotMatch(body, /merchantProfileId|orderStatus|paymentStatus/);
  assert.equal(nextMerchantOrderLineStatus("PENDING"), "IN_PREPARATION");
  assert.equal(nextMerchantOrderLineStatus("IN_PREPARATION"), "READY");
  assert.equal(nextMerchantOrderLineStatus("READY"), null);
});
