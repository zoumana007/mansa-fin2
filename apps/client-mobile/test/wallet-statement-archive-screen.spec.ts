import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  archiveWalletStatement,
  readWalletStatementConfirmation,
} from "../src/api/wallet-statement-archive";
import { financialDocumentFixture } from "./support/financial-document-fixture";

const session = {
  apiBaseUrl: "https://api.test",
  accessToken: "private-token",
  payerWalletId: "11111111-1111-4111-8111-111111111111",
};
const document = financialDocumentFixture({
  id: "22222222-2222-4222-8222-222222222222",
  publicReference: `fnd_${"a".repeat(40)}`,
});
const capture = {
  documentId: document.id,
  publicReference: document.publicReference,
  sourceSnapshotHash: "b".repeat(64),
  kind: "WALLET_LEDGER_STATEMENT_V1",
  version: 1,
  status: "GENERATING",
  officiallyIssued: false,
  artifactArchived: false,
  periodStart: document.periodStart,
  periodEnd: document.periodEnd,
  countryCode: document.countryCode,
  currencyCode: document.currencyCode,
  lines: ["private-movement"],
};
const reply =
  (value: unknown, status = 200): typeof fetch =>
  () =>
    Promise.resolve(new Response(JSON.stringify(value), { status }));

void test("a selected older document reads its scoped confirmation then archives that exact identity", async () => {
  const calls: string[] = [];
  const fetcher: typeof fetch = (url, init) => {
    assert.ok(typeof url === "string");
    calls.push(url);
    assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${session.accessToken}`);
    assert.equal(init?.redirect, "error");
    return Promise.resolve(
      new Response(
        JSON.stringify(
          url.endsWith("/archive")
            ? {
                documentId: document.id,
                publicReference: document.publicReference,
                versionNumber: 1,
                templateVersion: "wallet-private-pdf-v2",
                status: "GENERATING",
                officiallyIssued: false,
                artifactArchived: true,
                contentHash: "c".repeat(64),
                byteSize: 100,
              }
            : capture,
        ),
      ),
    );
  };
  const confirmation = await readWalletStatementConfirmation(session, document, fetcher);
  assert.equal(Object.hasOwn(confirmation, "lines"), false);
  const result = await archiveWalletStatement(session, confirmation, fetcher);
  assert.equal(result.documentId, document.id);
  assert.equal(result.sourceSnapshotHash, capture.sourceSnapshotHash);
  assert.equal(result.artifactArchived, true);
  assert.deepEqual(calls, [
    `https://api.test/v1/financial-documents/me/wallet-statements/${document.publicReference}`,
    `https://api.test/v1/financial-documents/me/wallet-statements/${document.publicReference}/archive`,
  ]);
});
void test("confirmation lookup rejects changed identity, scope, period and official lifecycle", async () => {
  for (const patch of [
    { documentId: session.payerWalletId },
    { publicReference: "other" },
    { kind: "OTHER" },
    { version: 2 },
    { countryCode: "FR" },
    { currencyCode: "EUR" },
    { periodStart: document.periodEnd },
    { periodEnd: document.periodStart },
    { status: "AVAILABLE" },
    { officiallyIssued: true },
    { artifactArchived: "true" },
    { sourceSnapshotHash: "bad" },
  ]) {
    await assert.rejects(
      readWalletStatementConfirmation(session, document, reply({ ...capture, ...patch })),
    );
  }
  for (const value of [null, [], "bad"])
    await assert.rejects(readWalletStatementConfirmation(session, document, reply(value)));
});
void test("ineligible documents and unsafe destinations fail before sending credentials", async () => {
  let calls = 0;
  const fetcher: typeof fetch = () => {
    calls++;
    return Promise.resolve(new Response(JSON.stringify(capture)));
  };
  for (const patch of [
    { status: "VOIDED" },
    { documentType: "SUBSCRIPTION_INVOICE" },
    { id: "../outside" },
    { publicReference: "invalid" },
    { issuedAt: document.createdAt },
  ])
    await assert.rejects(
      readWalletStatementConfirmation(session, { ...document, ...patch }, fetcher),
    );
  await assert.rejects(
    readWalletStatementConfirmation(
      { ...session, apiBaseUrl: "http://remote.test" },
      document,
      fetcher,
    ),
  );
  assert.equal(calls, 0);
});
void test("lookup errors do not leak server messages and include response-body deadlines", async () => {
  for (const status of [401, 403, 404, 500])
    await assert.rejects(
      readWalletStatementConfirmation(
        session,
        document,
        reply({ message: "private-storage-key" }, status),
      ),
      (error: Error) => !error.message.includes("private-storage-key"),
    );
  await assert.rejects(
    readWalletStatementConfirmation(session, document, () =>
      Promise.resolve(new Response("invalid JSON")),
    ),
  );
  const stalled = (() =>
    Promise.resolve({
      ok: true,
      json: () =>
        new Promise<unknown>(() => {
          /* Deliberately stalled body. */
        }),
    } as Response)) as typeof fetch;
  await assert.rejects(readWalletStatementConfirmation(session, document, stalled, 10), {
    name: "DocumentRequestTimeoutError",
  });
});
void test("archive UI is explicit, shares busy guards, refreshes metadata and keeps a non-official success notice", () => {
  const screen = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  const panel = readFileSync(
    new URL("../src/components/WalletStatementRequestPanel.tsx", import.meta.url),
    "utf8",
  );
  assert.match(panel, /onPress=\{\(\) => void run\("archive"\)\}/);
  assert.ok(panel.includes("await flow.archive(confirmed.publicReference)"));
  assert.ok(screen.includes("onPress={() => void archiveDocument()}"));
  assert.ok(screen.includes("disabled={downloading || archiving}"));
  assert.ok(screen.includes('requests.invalidate("archive")'));
  assert.ok(
    screen.includes('if (confirmedReference === undefined) requests.invalidate("confirmed")'),
  );
  assert.ok(screen.includes("if (!current()) return;"));
  assert.ok(screen.includes("await getClientFinancialDocument(session, document.id)"));
  assert.ok(
    screen.includes("Copie privée archivée et vérifiée. Elle reste non signée et non officielle."),
  );
  for (const source of [screen, panel]) {
    const effects = source.matchAll(/useEffect\(\(\) => \{([\s\S]*?)\}, \[/g);
    for (const effect of effects) assert.ok(!effect[1]?.includes(".archive("));
  }
});

void test("back can cancel a download while an older completion cannot release a newer operation", () => {
  const screen = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  const back =
    /accessibilityHint="Retourne à la liste des documents"([\s\S]*?)Retour aux documents/.exec(
      screen,
    )?.[1];
  assert.ok(back);
  assert.ok(back.includes("disabled={archiving}"));
  assert.match(back, /requests\.invalidate\("download"\);[\s\S]*documentOperation\.current = null/);
  assert.match(
    screen,
    /if \(documentOperation\.current === operation\) \{\s*documentOperation\.current = null;\s*setDownloading\(false\);/,
  );
});
