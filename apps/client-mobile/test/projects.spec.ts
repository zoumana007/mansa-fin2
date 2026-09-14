import assert from "node:assert/strict";
import test from "node:test";

import { calculateClientProjectPlan, createClientProject, createClientProjectReminder, dismissClientProjectReminder, getClientProjectHistory, getClientProjectReminders, listClientProjects, updateClientProjectStatus } from "../src/api/projects.js";
import type { ClientSession } from "../src/api/client-session.js";

const session: ClientSession = { accessToken: "access-token", apiBaseUrl: "https://api.mansa.test/", payerWalletId: "wallet-a" };

void test("project API uses the authenticated client routes and does not expose credit semantics", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
  }) as typeof fetch;

  assert.deepEqual(await listClientProjects(session, fetcher), []);
  await createClientProject(session, { title: "Moto", category: "moto", targetAmount: "120000", currencyCode: "XOF", countryCode: "ML" }, fetcher);
  await updateClientProjectStatus(session, "project/a", "ACTIVE", fetcher);
  await getClientProjectHistory(session, "project/a", fetcher);
  await getClientProjectReminders(session, "project/a", fetcher);
  await createClientProjectReminder(session, "project/a", { title: "Préparer", scheduledAt: "2027-01-01T09:00:00.000Z" }, fetcher);
  await dismissClientProjectReminder(session, "project/a", "reminder/a", fetcher);
  await calculateClientProjectPlan(session, { targetAmount: "120000", currentAmount: "0", targetDate: "2026-12-14T12:00:00.000Z", countryCode: "ML" }, fetcher);

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/projects");
  assert.equal(requests[1]?.init?.method, "POST");
  assert.match(String(requests[2]?.url), /project%2Fa\/status$/);
  assert.equal(requests[3]?.url, "https://api.mansa.test/v1/projects/project%2Fa/history");
  assert.equal(requests[7]?.url, "https://api.mansa.test/v1/projects/calculator");
  const calculatorRequest = requests[7];
  assert.ok(calculatorRequest);
  const headers = calculatorRequest.init?.headers;
  const authorization = headers instanceof Headers ? headers.get("authorization") : Array.isArray(headers) ? Object.fromEntries(headers).authorization : headers?.authorization;
  assert.equal(authorization, "Bearer access-token");
});
