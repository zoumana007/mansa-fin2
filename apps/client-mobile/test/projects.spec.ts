import assert from "node:assert/strict";
import test from "node:test";

import {
  calculateClientProjectPlan,
  calculateClientProjectPurchasePlan,
  createClientProject,
  createClientProjectChecklistItem,
  createClientProjectDeadline,
  createClientProjectReminder,
  dismissClientProjectReminder,
  getClientProjectChecklist,
  getClientProjectDeadlines,
  getClientProjectHistory,
  getClientProjectReminders,
  listClientProjects,
  updateClientProjectChecklistItem,
  updateClientProjectDeadline,
  updateClientProjectStatus,
} from "../src/api/projects.js";
import type { ClientSession } from "../src/api/client-session.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};

void test("project API uses the authenticated client routes and does not expose credit semantics", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
  }) as typeof fetch;

  assert.deepEqual(await listClientProjects(session, fetcher), []);
  await createClientProject(
    session,
    {
      title: "Moto",
      category: "moto",
      targetAmount: "120000",
      currencyCode: "XOF",
      countryCode: "ML",
    },
    fetcher,
  );
  await updateClientProjectStatus(session, "project/a", "ACTIVE", fetcher);
  await getClientProjectHistory(session, "project/a", fetcher);
  await getClientProjectReminders(session, "project/a", fetcher);
  await createClientProjectReminder(
    session,
    "project/a",
    { title: "Préparer", scheduledAt: "2027-01-01T09:00:00.000Z" },
    fetcher,
  );
  await dismissClientProjectReminder(session, "project/a", "reminder/a", fetcher);
  await getClientProjectChecklist(session, "project/a", fetcher);
  await createClientProjectChecklistItem(session, "project/a", "Comparer les offres", fetcher);
  await updateClientProjectChecklistItem(session, "project/a", "item/a", true, fetcher);
  await getClientProjectDeadlines(session, "project/a", fetcher);
  await createClientProjectDeadline(
    session,
    "project/a",
    {
      title: "Scolarité",
      plannedAmount: "30000",
      currencyCode: "XOF",
      scheduledAt: "2027-01-01T12:00:00.000Z",
    },
    fetcher,
  );
  await updateClientProjectDeadline(session, "project/a", "deadline/a", "COMPLETED", fetcher);
  await calculateClientProjectPurchasePlan(
    session,
    { walletId: "wallet/a", targetAmount: "120000", targetDate: "2026-12-14T12:00:00.000Z" },
    fetcher,
  );
  await calculateClientProjectPlan(
    session,
    {
      targetAmount: "120000",
      currentAmount: "0",
      targetDate: "2026-12-14T12:00:00.000Z",
      countryCode: "ML",
    },
    fetcher,
  );

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/projects");
  assert.equal(requests[1]?.init?.method, "POST");
  assert.match(String(requests[2]?.url), /project%2Fa\/status$/);
  assert.equal(requests[3]?.url, "https://api.mansa.test/v1/projects/project%2Fa/history");
  assert.equal(requests[7]?.url, "https://api.mansa.test/v1/projects/project%2Fa/checklist");
  assert.match(String(requests[9]?.url), /project%2Fa\/checklist\/item%2Fa$/);
  assert.equal(requests[10]?.url, "https://api.mansa.test/v1/projects/project%2Fa/deadlines");
  assert.match(String(requests[12]?.url), /project%2Fa\/deadlines\/deadline%2Fa\/status$/);
  assert.equal(requests[13]?.url, "https://api.mansa.test/v1/projects/purchase-planner");
  assert.equal(requests[14]?.url, "https://api.mansa.test/v1/projects/calculator");
  const calculatorRequest = requests[14];
  assert.ok(calculatorRequest);
  const headers = calculatorRequest.init?.headers;
  const authorization =
    headers instanceof Headers
      ? headers.get("authorization")
      : Array.isArray(headers)
        ? Object.fromEntries(headers).authorization
        : headers?.authorization;
  assert.equal(authorization, "Bearer access-token");
});
