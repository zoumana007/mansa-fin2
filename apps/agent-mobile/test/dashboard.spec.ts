import assert from "node:assert/strict";
import test from "node:test";
import type { AgentSession } from "../src/api/agent-session";
import { agentStatusLabel, getAgentDashboard } from "../src/api/dashboard";

void test("Agent dashboard loads authenticated float and merges recent cash activity", async () => {
  const session: AgentSession = {
    accessToken: "access-token",
    agentId: "agent-id",
    apiBaseUrl: "https://api.mansa.test/",
  };
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer access-token");
    const body = url.endsWith("/float")
      ? '{"agentId":"agent-id","agentStatus":"ACTIVE","positions":[]}'
      : '{"deposits":[{"id":"dep","publicReference":"dep_ref","status":"COMPLETED","amount":"1000","feeAmount":"0","currencyCode":"XOF","description":"Dépôt","createdAt":"2026-08-10T10:00:00.000Z","requestHash":"hidden"}],"withdrawals":[{"id":"wdr","publicReference":"wdr_ref","status":"COMPLETED","amount":"500","feeAmount":"0","currencyCode":"XOF","description":"Retrait","createdAt":"2026-08-10T11:00:00.000Z","tokenHash":"hidden"}]}';
    return Promise.resolve(
      new Response(body, { status: 200, headers: { "content-type": "application/json" } }),
    );
  }) as typeof fetch;

  const dashboard = await getAgentDashboard(session, fetcher);
  assert.equal(dashboard.agentStatus, "ACTIVE");
  assert.deepEqual(
    dashboard.activity.map(({ kind }) => kind),
    ["WITHDRAWAL", "DEPOSIT"],
  );
  assert.doesNotMatch(JSON.stringify(dashboard), /requestHash|tokenHash|hidden/);
});

void test("Agent statuses remain forward compatible", () => {
  assert.equal(agentStatusLabel("ACTIVE"), "Actif");
  assert.equal(agentStatusLabel("FUTURE_STATUS"), "FUTURE_STATUS");
});
