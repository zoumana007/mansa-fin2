import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { walletStatementCsvFileName, walletStatementCsvUrl } from "../src/api/wallet-statement-csv";
import {
  downloadPrivateDocument,
  type PrivatePdfDevice,
} from "../src/services/private-pdf-download";

const reference = `fnd_${"a".repeat(40)}`;
const session = {
  apiBaseUrl: "https://api.test/",
  accessToken: "private-token",
  payerWalletId: "wallet",
};
const input = {
  url: walletStatementCsvUrl(session, reference),
  fileName: walletStatementCsvFileName(reference),
  dialogTitle: "Relevé CSV",
  format: "csv" as const,
};
function device() {
  const created: string[] = [],
    removed: string[] = [],
    shared: string[] = [];
  const adapter: PrivatePdfDevice = {
    documentDirectory: "file:///private/",
    isSharingAvailable: () => Promise.resolve(true),
    makeDirectory: (uri) => {
      created.push(uri);
      return Promise.resolve();
    },
    download: (url, destination, authorization) => {
      assert.equal(url, input.url);
      assert.equal(authorization, "Bearer private-token");
      return Promise.resolve({
        status: 200,
        uri: destination,
        headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Length": "100" },
      });
    },
    fileSize: () => Promise.resolve(100),
    readPrefix: () => Promise.resolve(Buffer.from("schem").toString("base64")),
    readTail: () => Promise.reject(new Error("CSV must not read a PDF trailer")),
    share: (uri) => {
      shared.push(uri);
      return Promise.resolve();
    },
    removeDirectory: (uri) => {
      removed.push(uri);
      return Promise.resolve();
    },
  };
  return { adapter, created, removed, shared };
}

void test("CSV uses the existing owner-scoped export route and opaque bounded filename", () => {
  assert.equal(
    input.url,
    `https://api.test/v1/financial-documents/me/wallet-statements/${reference}/csv`,
  );
  assert.equal(input.fileName, `mansa-wallet-${reference}.csv`);
  assert.ok(!input.url.includes(session.accessToken));
  for (const invalid of ["../private", `${reference}?token=secret`, "fnd_", "x".repeat(500)]) {
    assert.throws(() => walletStatementCsvUrl(session, invalid));
    assert.throws(() => walletStatementCsvFileName(invalid));
  }
});

void test("CSV is handed to native sharing from the authenticated original file without monetary conversion", async () => {
  const state = device();
  const uri = await downloadPrivateDocument(session, input, state.adapter);
  assert.ok(uri.endsWith(input.fileName));
  assert.deepEqual(state.shared, [uri]);
  assert.equal(state.removed.length, 0);
});

void test("JSON, HTML and PDF payloads cannot masquerade as a statement CSV", async () => {
  for (const [mime, prefix] of [
    ["application/json", "schem"],
    ["text/html", "<html"],
    ["text/csv", "%PDF-"],
    ["text/csv", '{"err'],
  ] as const) {
    const state = device();
    state.adapter.download = (_url, destination) =>
      Promise.resolve({ status: 200, uri: destination, headers: { "Content-Type": mime } });
    state.adapter.readPrefix = () => Promise.resolve(Buffer.from(prefix).toString("base64"));
    await assert.rejects(downloadPrivateDocument(session, input, state.adapter));
    assert.equal(state.shared.length, 0);
    assert.deepEqual(state.removed, state.created);
  }
});

void test("CSV rejects format confusion and unsafe destinations before making any file", async () => {
  for (const change of [
    { fileName: "statement.pdf" },
    { fileName: "../statement.csv" },
    { url: "https://other.test/statement.csv" },
    { url: `${input.url}?token=secret` },
  ]) {
    const state = device();
    await assert.rejects(downloadPrivateDocument(session, { ...input, ...change }, state.adapter));
    assert.equal(state.created.length, 0);
  }
});

void test("truncated CSVs and native sharing failure clean only their own download attempt", async () => {
  for (const failure of ["size", "share"]) {
    const state = device();
    if (failure === "size") state.adapter.fileSize = () => Promise.resolve(99);
    else state.adapter.share = () => Promise.reject(new Error("cancelled"));
    await assert.rejects(downloadPrivateDocument(session, input, state.adapter));
    assert.deepEqual(state.removed, state.created);
  }
});

void test("CSV is wired in both the confirmed creation panel and existing document details", () => {
  const panel = readFileSync(
    new URL("../src/components/WalletStatementRequestPanel.tsx", import.meta.url),
    "utf8",
  );
  const screen = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  const native = readFileSync(new URL("../src/services/private-pdf.ts", import.meta.url), "utf8");
  assert.match(
    panel,
    /downloadAndShareWalletStatementCsv\(\s*session,\s*confirmed\.publicReference,\s*\(\) => epoch\.current === current,/,
  );
  assert.ok(
    screen.includes(
      "downloadAndShareWalletStatementCsv(session, selected.publicReference, current)",
    ),
  );
  assert.ok(native.includes("public.comma-separated-values-text"));
  assert.ok(native.includes('"text/csv"'));
});
