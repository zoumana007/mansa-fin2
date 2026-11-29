import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session.js";
import { createExpenseGroup, listExpenseGroups } from "../src/api/transfers.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};
const input = {
  name: "Voyage à Dakar",
  countryCode: "ML",
  environment: "test",
  memberHandles: ["amina"],
};
const group = {
  publicReference: `exg_${"a".repeat(32)}`,
  name: input.name,
  description: null,
  countryCode: input.countryCode,
  environment: input.environment,
  members: [{ role: "MEMBER", firstName: "Amina", mansaIdentifier: "amina" }],
};

void test("expense groups use authenticated, bounded client routes", async () => {
  const requests: { url: string; init?: RequestInit }[] = [];
  const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    requests.push(init === undefined ? { url } : { url, init });
    return Promise.resolve(
      Response.json(
        init?.method === "POST"
          ? { publicReference: group.publicReference, memberships: [] }
          : requests.length === 1
            ? []
            : [group],
      ),
    );
  }) as typeof fetch;

  assert.deepEqual(await listExpenseGroups(session, fetcher), []);
  assert.deepEqual(await createExpenseGroup(session, input, fetcher), group);

  assert.equal(requests[0]?.url, "https://api.mansa.test/v1/transfers/expense-groups/me");
  assert.equal(requests[1]?.url, "https://api.mansa.test/v1/transfers/expense-groups");
  assert.ok(requests[1].init);
  assert.equal(requests[1].init.method, "POST");
  assert.equal(requests[2]?.url, "https://api.mansa.test/v1/transfers/expense-groups/me");
  assert.equal(requests[1].init.redirect, "error");
});

void test("a group is not usable until its public members are confirmed by a fresh read", async () => {
  for (const response of [
    [],
    [{ ...group, countryCode: "FR" }],
    [{ ...group, members: undefined }],
  ]) {
    await assert.rejects(
      createExpenseGroup(session, input, (_url, init) =>
        Promise.resolve(
          Response.json(
            init?.method === "POST" ? { publicReference: group.publicReference } : response,
          ),
        ),
      ),
    );
  }
});
