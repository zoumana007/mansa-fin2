import assert from "node:assert/strict";
import test from "node:test";
import {
  tontineReceiptPdfUrl,
  tontineReceiptPdfFileName,
  tontineContributionReceiptPdfUrl,
  tontineContributionReceiptPdfFileName,
} from "../src/api/tontine-receipt-pdf";
import { downloadPrivatePdf, type PrivatePdfDevice } from "../src/services/private-pdf-download";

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
  ]) {
    const state = device();
    await assert.rejects(downloadPrivatePdf(session, { ...input, ...changed }, state.transport));
    assert.equal(state.created.length, 0);
  }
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
