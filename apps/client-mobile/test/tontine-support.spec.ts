import assert from "node:assert/strict";
import { test } from "node:test";
import { financialDocumentFixture } from "./support/financial-document-fixture";
import {
  loadTontineSupport,
  submitTontineSupport,
  tontineDisputeTypes,
  validateTontineSupport,
  tontineExitAssessment,
  submitTontineDisputeDocument,
} from "../src/services/tontine-support";
const session = {
  apiBaseUrl: "https://api.example.test",
  accessToken: "test",
  payerWalletId: "wallet",
};
void test("exit assessment preserves exact amounts and refuses malformed snapshots", () => {
  const snapshot = {
    classification: "AFTER_RECEIVED_TURN",
    unsettledContributionAmount: "9007199254740993123",
    confirmedContributionCount: 2,
    unsettledContributionCount: 3,
    futureContributionCount: 2,
  };
  assert.equal(tontineExitAssessment(snapshot)?.unsettledContributionAmount, "9007199254740993123");
  assert.equal(tontineExitAssessment({ ...snapshot, unsettledContributionAmount: 12 }), null);
  assert.equal(tontineExitAssessment({ ...snapshot, futureContributionCount: 1.2 }), null);
  assert.equal(tontineExitAssessment(null), null);
});
void test("dispute evidence rejects invented documents, stale states and unconfirmed attachments", async () => {
  const original = globalThis.fetch;
  let status = "EVIDENCE_REQUESTED";
  let persisted = false;
  let posts = 0;
  globalThis.fetch = async (url, init) => {
    await Promise.resolve();
    const path = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    let payload: unknown = [];
    if (path.endsWith("/financial-documents/me")) payload = [financialDocumentFixture()];
    else if (path.endsWith("/disputes")) payload = [{ publicReference: "dispute", status }];
    else if (init?.method === "POST") {
      posts++;
      assert.equal(typeof init.body, "string");
      assert.deepEqual(JSON.parse(init.body as string), {
        financialDocumentReference: "doc_owned",
      });
      payload = { publicReference: "evidence" };
    } else if (persisted)
      payload = [
        { publicReference: "evidence", financialDocument: { publicReference: "doc_owned" } },
      ];
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  try {
    await assert.rejects(submitTontineDisputeDocument(session, "group", "dispute", "invented"));
    assert.equal(posts, 0);
    status = "RESOLVED";
    await assert.rejects(submitTontineDisputeDocument(session, "group", "dispute", "doc_owned"));
    assert.equal(posts, 0);
    status = "EVIDENCE_REQUESTED";
    await assert.rejects(
      submitTontineDisputeDocument(session, "group", "dispute", "doc_owned"),
      /Confirmation/,
    );
    assert.equal(posts, 1);
    persisted = true;
    const records = await submitTontineDisputeDocument(session, "group", "dispute", "doc_owned");
    assert.equal(records[0]?.publicReference, "evidence");
  } finally {
    globalThis.fetch = original;
  }
});
void test("support validates every documented dispute type without accepting arbitrary actions", () => {
  for (const [type] of tontineDisputeTypes)
    assert.equal(
      validateTontineSupport({ kind: "dispute", type, reason: "  Motif valable  " }).kind,
      "dispute",
    );
  assert.throws(() =>
    validateTontineSupport({ kind: "dispute", type: "RESOLVE", reason: "valable" }),
  );
  assert.throws(() => validateTontineSupport({ kind: "exit", reason: "ab" }));
  assert.throws(() => validateTontineSupport({ kind: "exit", reason: "a".repeat(501) }));
  assert.throws(() =>
    validateTontineSupport({
      kind: "incident",
      type: "DEATH",
      memberHandle: "",
      reason: "valable",
    }),
  );
});
void test("support freezes a normalized review rather than mutating form input", () => {
  const proposed = { kind: "exit" as const, reason: "  Je demande ma sortie  " };
  const reviewed = validateTontineSupport(proposed);
  proposed.reason = "Autre texte";
  assert.equal("reason" in reviewed && reviewed.reason, "Je demande ma sortie");
});
void test("support confirms persistent server dates, blocks stale cancellation and unsafe retries", async () => {
  const original = globalThis.fetch;
  let exits: unknown[] = [];
  let persist = true;
  let posts = 0;
  const calls: string[] = [];
  globalThis.fetch = async (url: string | URL | Request, init?: RequestInit) => {
    await Promise.resolve();
    const path = typeof url === "string" ? url : url instanceof URL ? url.href : url.url;
    calls.push(path);
    assert.equal((init?.headers as Record<string, string>).authorization, "Bearer test");
    let payload: unknown = [];
    if (init?.method === "POST") {
      posts++;
      payload = {
        publicReference: "tnex_one",
        status: "PENDING",
        requestedAt: "2026-10-10T00:00:00Z",
        assessmentSnapshot: {},
      };
      if (persist)
        exits = [
          {
            ...(payload as object),
            reason: "Sortie demandée",
            resolvedAt: null,
            member: { user: { profile: { mansaIdentifier: "amina", firstName: "Amina" } } },
          },
        ];
    } else if (path.endsWith("/exit-requests")) payload = exits;
    else if (path.endsWith("/tnt_group")) payload = { status: "ACTIVE", members: [] };
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  try {
    const context = await submitTontineSupport(session, "tnt_group", {
      kind: "exit",
      reason: "Sortie demandée",
    });
    assert.equal(context.exits[0]?.requestedAt, "2026-10-10T00:00:00Z");
    assert.equal(posts, 1);
    await assert.rejects(
      submitTontineSupport(session, "tnt_group", { kind: "cancel", requestReference: "another" }),
    );
    assert.equal(posts, 1);
    exits = [];
    persist = false;
    await assert.rejects(
      submitTontineSupport(session, "tnt_group", { kind: "exit", reason: "Sortie demandée" }),
      /Confirmation persistante/,
    );
    assert.equal(posts, 2, "no automatic mutation retries");
    assert.ok(calls.every((path) => !/ledger|payout|execute|transition/.test(path)));
    await loadTontineSupport(session, "tnt_group");
  } finally {
    globalThis.fetch = original;
  }
});
