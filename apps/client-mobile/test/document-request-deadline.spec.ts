import assert from "node:assert/strict";
import test from "node:test";
import {
  withDocumentRequestDeadline,
  DocumentRequestTimeoutError,
} from "../src/api/document-request-deadline";
import {
  listClientFinancialDocuments,
  getClientFinancialDocument,
} from "../src/api/financial-documents";
import { requestWalletStatement } from "../src/api/wallet-statements";
import {
  createWalletStatementRequestFlow,
  type StatementIntentStore,
} from "../src/services/wallet-statement-request-flow";

const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "test-token",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const period = { periodStart: "2026-01-01T00:00:00.000Z", periodEnd: "2026-02-01T00:00:00.000Z" };
const key = "22222222-2222-4222-8222-222222222222";
const never = () => new Promise<never>(() => undefined);

void test("deadline settles and aborts even when a transport never resolves or observes abort", async () => {
  let observed: AbortSignal | undefined;
  await assert.rejects(
    withDocumentRequestDeadline((signal) => {
      observed = signal;
      return never();
    }, 5),
    DocumentRequestTimeoutError,
  );
  assert.equal(observed?.aborted, true);
});

void test("successful operations retain their result and invalid durations never run a transport", async () => {
  assert.equal(
    await withDocumentRequestDeadline(() => Promise.resolve("confirmed"), 100),
    "confirmed",
  );
  let calls = 0;
  for (const timeout of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 30_001]) {
    await assert.rejects(
      withDocumentRequestDeadline(() => {
        calls++;
        return Promise.resolve(true);
      }, timeout),
    );
  }
  assert.equal(calls, 0);
});

void test("metadata list and detail requests carry abort signals and do not remain blocked reading JSON", async () => {
  const fetcher: typeof fetch = (_url, init) => {
    assert.ok(init?.signal instanceof AbortSignal);
    const response = new Response("[]");
    response.json = never;
    return Promise.resolve(response);
  };
  await assert.rejects(
    listClientFinancialDocuments(session, fetcher, 5),
    DocumentRequestTimeoutError,
  );
  await assert.rejects(
    getClientFinancialDocument(session, "document", fetcher, 5),
    DocumentRequestTimeoutError,
  );
});

void test("a timed-out POST keeps the persistent intent and retries with the same key after restart", async () => {
  let raw: string | null = null;
  const bodies: unknown[] = [];
  const store: StatementIntentStore = {
    read: () => Promise.resolve(raw),
    write: (value) => {
      raw = value;
      return Promise.resolve();
    },
    remove: () => {
      raw = null;
      return Promise.resolve();
    },
  };
  const fetcher: typeof fetch = (_url, init) => {
    assert.ok(init?.signal instanceof AbortSignal);
    assert.equal(init.redirect, "error");
    bodies.push(init.body);
    if (bodies.length === 1) return never();
    return Promise.resolve(
      new Response(
        JSON.stringify({
          ...period,
          walletId: session.payerWalletId,
          kind: "WALLET_LEDGER_STATEMENT_V1",
          version: 1,
          status: "GENERATING",
          officiallyIssued: false,
          artifactArchived: false,
          publicReference: `fnd_${"a".repeat(40)}`,
          sourceSnapshotHash: "b".repeat(64),
        }),
      ),
    );
  };
  const send: typeof requestWalletStatement = (actor, intent) =>
    requestWalletStatement(actor, intent, fetcher, 5);
  const first = createWalletStatementRequestFlow(session, store, () => key, send);
  await assert.rejects(first.submit(period), DocumentRequestTimeoutError);
  assert.deepEqual(await first.restore(), { period, confirmed: null });
  const restarted = createWalletStatementRequestFlow(
    session,
    store,
    () => {
      throw new Error("must not generate another key");
    },
    send,
  );
  const confirmed = await restarted.submit(period);
  assert.equal(confirmed.publicReference, `fnd_${"a".repeat(40)}`);
  assert.equal(bodies[0], bodies[1]);
});

void test("statement timeout also covers a response body that stalls after successful headers", async () => {
  const fetcher: typeof fetch = () => {
    const response = new Response("{}");
    response.json = never;
    return Promise.resolve(response);
  };
  await assert.rejects(
    requestWalletStatement(
      session,
      { ...period, walletId: session.payerWalletId, requestKey: key },
      fetcher,
      5,
    ),
    DocumentRequestTimeoutError,
  );
});
