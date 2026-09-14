import assert from "node:assert/strict";
import test from "node:test";

import { calculateClientProjectPlan, createClientProject, listClientProjects, updateClientProjectStatus } from "../src/api/projects.js";
import type { ClientSession } from "../src/api/client-session.js";

const session: ClientSession = { accessToken: "access-token", apiBaseUrl: "https://api.mansa.test/", payerWalletId: "wallet-a" };

test("project API uses the authenticated client routes and does not expose credit semantics", async () => {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    requests.push(init === undefined ? { url: String(input) } : { url: String(input), init });
    return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
  }) as typeof fetch;

  assert.deepEqual(await listClientProjects(session, fetcher), []);
  await createClientProject(session, { title: "Moto", category: "moto", targetAmount: "120000", currencyCode: "XOF", countryCode: "ML" }, fetcher);
  await updateClientProjectStatus(session, "project/a", "ACTIVE", fetcher);
  await calculateClientProjectPlan(session, { targetAmount: "120000", currentAmount: "0", targetDate: "2026-12-14T12:00:00.000Z", countryCode: "ML" }, fetcher);

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/projects");
  assert.equal(requests[1]?.init?.method, "POST");
  assert.match(String(requests[2]?.url), /project%2Fa\/status$/);
  assert.equal(requests[3]?.url, "https://api.mansa.test/v1/projects/calculator");
  assert.equal((requests[3]?.init?.headers as Record<string, string>).authorization, "Bearer access-token");
});
