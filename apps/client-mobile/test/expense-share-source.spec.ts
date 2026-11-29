import assert from "node:assert/strict";
import test from "node:test";

import type { ClientSession } from "../src/api/client-session.js";
import { createExpenseShare } from "../src/api/transfers.js";

const session: ClientSession = {
  accessToken: "access-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet-a",
};
const input = {
  sourceTransactionId: "00000000-0000-4000-8000-000000000001",
  totalAmount: "1200",
  currencyCode: "XOF",
  countryCode: "ML",
  environment: "test",
  participants: [{ participantRef: "amina", amount: "600" }],
};
const confirmation = { ...input, publicReference: `exp_${"a".repeat(32)}` };

void test("a transaction-linked expense share sends only the selected transaction identifier", async () => {
  let payload: unknown = null;
  const fetcher = ((_input: URL | RequestInfo, init?: RequestInit) => {
    if (typeof init?.body !== "string") throw new Error("Expected a JSON request body");
    payload = JSON.parse(init.body) as unknown;
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    return Promise.resolve(Response.json(confirmation));
  }) as typeof fetch;

  await createExpenseShare(
    session,
    {
      sourceTransactionId: "00000000-0000-4000-8000-000000000001",
      totalAmount: "1200",
      currencyCode: "XOF",
      countryCode: "ML",
      environment: "test",
      participants: [{ participantRef: "amina", amount: "600" }],
    },
    fetcher,
  );

  assert.deepEqual(payload, {
    sourceTransactionId: "00000000-0000-4000-8000-000000000001",
    totalAmount: "1200",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "test",
    participants: [{ participantRef: "amina", amount: "600" }],
  });
});

void test("a mismatched or incomplete share is never confirmed to the caller", async () => {
  for (const response of [
    {},
    { ...confirmation, sourceTransactionId: "other" },
    { ...confirmation, totalAmount: "1201" },
    { ...confirmation, participants: [{ participantRef: "amina", amount: "601" }] },
  ]) {
    await assert.rejects(
      createExpenseShare(session, input, () => Promise.resolve(Response.json(response))),
      /non confirmée/,
    );
  }
});
