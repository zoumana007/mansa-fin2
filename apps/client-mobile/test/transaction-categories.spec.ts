import assert from "node:assert/strict";
import test from "node:test";
import { listClientTransactionCategories, setClientTransactionCategory } from "../src/api/transaction-categories.js";
import type { ClientSession } from "../src/api/client-session.js";
const session: ClientSession = { accessToken: "access-token", apiBaseUrl: "https://api.mansa.test/", payerWalletId: "wallet-a" };
void test("transaction categories use authenticated owner-scoped routes", async () => { const requests: { url: string; init?: RequestInit }[] = []; const fetcher = ((input: URL | RequestInfo, init?: RequestInit) => { const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url; requests.push(init === undefined ? { url } : { url, init }); return Promise.resolve(new Response(JSON.stringify([]), { status: 200 })); }) as typeof fetch; await listClientTransactionCategories(session, fetcher); await setClientTransactionCategory(session, "transaction/a", "transport", fetcher); assert.equal(requests[0]?.url, "https://api.mansa.test/v1/transaction-categories"); assert.match(String(requests[1]?.url), /transaction%2Fa$/); });
