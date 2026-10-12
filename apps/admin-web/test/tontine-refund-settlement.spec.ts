import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { TontineRefundSettlementWorkspace } from "../src/components/TontineRefundSettlementWorkspace";
import {
  requestRefundSettlement,
  parseRefundSettlement,
} from "../src/tontine/tontine-refund-settlement";

const session = {
  apiBaseUrl: "https://api.mansa.test",
  accessToken: "test-token",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.refund.execute"]),
  },
};
const context = { reference: "tnt_test", countryCode: "ML", environment: "SANDBOX" };
const row = {
  publicReference: "tnrs_test",
  refundReference: "tnrf_test",
  contributionReference: "tnc_test",
  status: "PAID",
  amount: "1000",
  currencyCode: "XOF",
  paidAt: new Date().toISOString(),
};
void test("Control executes with private scoped transport then reads proof, never accepts mismatched payment", async () => {
  const requests: RequestInit[] = [];
  const fetcher = (url: string | URL | Request, input?: RequestInit) => {
    assert.match(
      typeof url === "string" ? url : url instanceof URL ? url.href : url.url,
      /refund-instructions\/tnrf_test\/settlement/,
    );
    assert.ok(input);
    assert.equal(input.cache, "no-store");
    assert.equal(input.redirect, "error");
    assert.equal(input.credentials, "omit");
    requests.push(input);
    return Promise.resolve(new Response(JSON.stringify(row), { status: 200 }));
  };
  assert.deepEqual(
    await requestRefundSettlement(session, context, "tnrf_test", "Principal approuvé", fetcher),
    row,
  );
  assert.deepEqual(
    await requestRefundSettlement(session, context, "tnrf_test", null, fetcher),
    row,
  );
  assert.equal(requests[0]?.method, "POST");
  assert.equal(requests[1]?.method, "GET");
  const body = requests[0].body;
  assert.equal(typeof body, "string");
  assert.deepEqual(JSON.parse(body as string), {
    countryCode: "ML",
    environment: "SANDBOX",
    note: "Principal approuvé",
  });
  for (const change of [
    { status: "RESERVED" },
    { amount: "-1" },
    { refundReference: "tnrf_other" },
    { paidAt: "invalid" },
  ])
    assert.throws(() => parseRefundSettlement({ ...row, ...change }, "tnrf_test"));
});
void test("review permission alone cannot execute; unsafe endpoints are rejected before any request", async () => {
  for (const candidate of [
    {
      ...session,
      access: { ...session.access, permissions: new Set(["tontine.compliance.review"]) },
    },
    { ...session, access: { ...session.access, mfaVerified: false } },
    { ...session, apiBaseUrl: "http://untrusted.test" },
  ])
    await assert.rejects(
      requestRefundSettlement(candidate, context, "tnrf_test", "Principal approuvé", () => {
        throw new Error("must not call");
      }),
    );
});
void test("Control shows a disabled execution until explicit confirmation and hides it from reviewers", () => {
  const markup = renderToStaticMarkup(createElement(TontineRefundSettlementWorkspace, { session }));
  assert.match(markup, /Consulter le règlement/);
  assert.match(markup, /Exécuter le remboursement manuel/);
  assert.match(markup, /type="button" disabled=""/);
  assert.equal(
    renderToStaticMarkup(
      createElement(TontineRefundSettlementWorkspace, {
        session: { ...session, access: { ...session.access, permissions: new Set<string>() } },
      }),
    ),
    "",
  );
});
