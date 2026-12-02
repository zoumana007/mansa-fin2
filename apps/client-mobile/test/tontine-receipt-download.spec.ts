import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  tontineReceiptPdfUrl,
  tontineReceiptPdfFileName,
  tontineContributionReceiptPdfUrl,
  tontineContributionReceiptPdfFileName,
} from "../src/api/tontine-receipt-pdf";
import {
  downloadPrivatePdf,
  PRIVATE_PDF_MAX_BYTES,
  type PrivatePdfDevice,
} from "../src/services/private-pdf-download";

const session = {
  apiBaseUrl: "https://api.example.test",
  accessToken: "test-token",
  payerWalletId: "wallet",
};
const input = {
  url: "https://api.example.test/v1/tontines/tnt/rounds/1/payout-receipt/pdf",
  fileName: "mansa-recu.pdf",
  dialogTitle: "Reçu Mansa",
};

void test("cotisation PDF uses the dedicated authenticated route and a bounded filename", () => {
  assert.equal(
    tontineContributionReceiptPdfUrl(session, "tnc_test"),
    "https://api.example.test/v1/tontines/contributions/tnc_test/receipt/pdf",
  );
  assert.equal(
    tontineContributionReceiptPdfFileName("tnc_test"),
    "mansa-recu-cotisation-tnc_test.pdf",
  );
  for (const invalid of ["", "../other", "a/b", "a?token=secret", "x".repeat(101)]) {
    assert.throws(() => tontineContributionReceiptPdfUrl(session, invalid));
    assert.throws(() => tontineContributionReceiptPdfFileName(invalid));
  }
});

function device(failure = "") {
  const created: string[] = [],
    removed: string[] = [],
    shared: string[] = [];
  const transport: PrivatePdfDevice = {
    documentDirectory: failure === "storage" ? null : "file:///private/",
    isSharingAvailable: () => Promise.resolve(failure !== "unavailable"),
    makeDirectory: (directory) => {
      created.push(directory);
      return Promise.resolve();
    },
    download: (url, destination, authorization) => {
      assert.equal(url, input.url);
      assert.equal(authorization, "Bearer test-token");
      if (failure === "network") return Promise.reject(new Error("Network unavailable"));
      return Promise.resolve({
        uri: failure === "path" ? "file:///outside.pdf" : destination,
        status: failure === "partial" ? 206 : failure === "unauthorized" ? 401 : 200,
        headers: { "Content-Type": failure === "json" ? "application/json" : "application/pdf" },
      });
    },
    readPrefix: () =>
      failure === "read"
        ? Promise.reject(new Error("Read failed"))
        : Promise.resolve(failure === "signature" ? "eyJlc" : "JVBERi0="),
    readTail: () =>
      Promise.resolve(
        Buffer.from("\nstartxref\n30\n%%EOF\n".padStart(100, " ")).toString("base64"),
      ),
    fileSize: () =>
      failure === "size" ? Promise.reject(new Error("Size read failed")) : Promise.resolve(100),
    share: (uri) => {
      if (failure === "share") return Promise.reject(new Error("Share failed"));
      shared.push(uri);
      return Promise.resolve();
    },
    removeDirectory: (directory) => {
      removed.push(directory);
      return Promise.resolve();
    },
  };
  return { transport, created, removed, shared };
}

void test("valid PDFs use private storage and native sharing while preserving completed downloads", async () => {
  const state = device();
  const uri = await downloadPrivatePdf(session, input, state.transport);
  assert.match(uri, /^file:\/\/\/private\/pdf-[A-Za-z0-9_-]+\/mansa-recu\.pdf$/);
  assert.deepEqual(state.shared, [uri]);
  assert.equal(state.removed.length, 0);
});

void test("failed or invalid downloads cannot be shared and only the current attempt is removed", async () => {
  for (const failure of [
    "network",
    "partial",
    "unauthorized",
    "json",
    "signature",
    "read",
    "share",
    "path",
    "size",
  ]) {
    const state = device(failure);
    await assert.rejects(downloadPrivatePdf(session, input, state.transport));
    assert.equal(state.shared.length, 0);
    assert.equal(state.created.length, 1);
    assert.deepEqual(state.removed, state.created);
  }
});

void test("missing device capabilities and unsafe destinations fail before any filesystem changes", async () => {
  for (const failure of ["storage", "unavailable"]) {
    const state = device(failure);
    await assert.rejects(downloadPrivatePdf(session, input, state.transport));
    assert.equal(state.created.length, 0);
  }
  for (const changed of [
    { url: "https://evil.example/pdf" },
    { fileName: "../receipt.pdf" },
    { url: "https://user:pass@api.example.test/pdf" },
    { url: `${input.url}?token=secret` },
    { url: `${input.url}#secret` },
  ]) {
    const state = device();
    await assert.rejects(downloadPrivatePdf(session, { ...input, ...changed }, state.transport));
    assert.equal(state.created.length, 0);
  }
});

void test("remote HTTP and unsafe API contexts never receive an authorization header or create files", async () => {
  for (const apiBaseUrl of [
    "http://api.example.test",
    "file:///private",
    "https://user:pass@api.example.test",
    "https://api.example.test?token=secret",
  ]) {
    const state = device();
    await assert.rejects(
      downloadPrivatePdf(
        { ...session, apiBaseUrl },
        { ...input, url: `${apiBaseUrl}/file.pdf` },
        state.transport,
      ),
    );
    assert.equal(state.created.length, 0);
  }
});

void test("local loopback development stays supported without permitting remote HTTP", async () => {
  const state = device();
  const url = "http://127.0.0.1:3000/v1/receipt/pdf";
  state.transport.download = (actual, destination, authorization) => {
    assert.equal(actual, url);
    assert.equal(authorization, "Bearer test-token");
    return Promise.resolve({
      uri: destination,
      status: 200,
      headers: { "Content-Type": "application/pdf" },
    });
  };
  await downloadPrivatePdf(
    { ...session, apiBaseUrl: "http://127.0.0.1:3000" },
    { ...input, url },
    state.transport,
  );
  assert.equal(state.shared.length, 1);
});

void test("empty, truncated, oversized and non-integral PDF sizes cannot be shared", async () => {
  for (const size of [
    0,
    5,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    PRIVATE_PDF_MAX_BYTES + 1,
  ]) {
    const state = device();
    state.transport.fileSize = () => Promise.resolve(size);
    await assert.rejects(downloadPrivatePdf(session, input, state.transport));
    assert.equal(state.shared.length, 0);
    assert.deepEqual(state.removed, state.created);
  }
});

void test("uncompressed Content-Length must match actual bytes; compressed lengths are not compared to decoded bytes", async () => {
  for (const length of ["99", "101", "0", "-1", "1.5", "99999999999999999999", "invalid"]) {
    const state = device();
    state.transport.download = (_url, destination) =>
      Promise.resolve({
        uri: destination,
        status: 200,
        headers: { "content-type": "application/pdf", "content-length": length },
      });
    await assert.rejects(downloadPrivatePdf(session, input, state.transport));
    assert.equal(state.shared.length, 0);
    assert.deepEqual(state.removed, state.created);
  }
  for (const headers of [
    { "Content-Length": "100" },
    { "Content-Length": "50", "Content-Encoding": "gzip" },
  ]) {
    const state = device();
    state.transport.download = (_url, destination) =>
      Promise.resolve({
        uri: destination,
        status: 200,
        headers: { "content-type": "application/pdf", ...headers },
      });
    await downloadPrivatePdf(session, input, state.transport);
    assert.equal(state.shared.length, 1);
  }
});

void test("all three Tontine receipt screens forward the active action to native sharing", () => {
  const source = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");
  const financial = source("screens/TontineFinancialScreen.tsx");
  const refund = source("screens/TontineRefundReceiptsScreen.tsx");
  const adapter = source("services/tontine-receipt-pdf.ts");
  const action = source("hooks/useTontineAction.ts");
  assert.match(
    financial,
    /downloadAndShareTontineContributionReceiptPdf\(\s*session,\s*record\.publicReference,\s*isCurrent/,
  );
  assert.match(
    financial,
    /downloadAndShareTontineReceiptPdf\(\s*session,\s*reference,\s*roundNumber,\s*isCurrent/,
  );
  assert.match(
    refund,
    /downloadAndShareTontineRefundReceiptPdf\(\s*session,\s*reference,\s*receipt\.sourceSnapshot\.refundReference,\s*isCurrent/,
  );
  assert.ok(refund.includes('receipt?.publicReference ?? ""'));
  assert.equal((adapter.match(/},\s*canShare,?\s*\)/g) ?? []).length, 3);
  assert.ok(action.includes("latest.current === lease"));
  assert.ok(action.includes("task(() => isCurrent() && latest.current.online)"));
});

void test("receipt download encodes references and never places credentials in URLs", () => {
  const session = {
    apiBaseUrl: "https://api.example.test/",
    accessToken: "secret-test-token",
    payerWalletId: "wallet",
  };
  const url = tontineReceiptPdfUrl(session, "tnt/ref?other=1", 2);
  assert.equal(
    url,
    "https://api.example.test/v1/tontines/tnt%2Fref%3Fother%3D1/rounds/2/payout-receipt/pdf",
  );
  assert.equal(url.includes(session.accessToken), false);
  assert.match(tontineReceiptPdfFileName("../../test?💸", 2), /^[A-Za-z0-9_-]+\.pdf$/);
  assert.equal(tontineReceiptPdfFileName("", 1), "mansa-recu-tontine-tour-1.pdf");
  for (const invalid of [0, -1, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => tontineReceiptPdfUrl(session, "tnt", invalid));
    assert.throws(() => tontineReceiptPdfFileName("tnt", invalid));
  }
});
