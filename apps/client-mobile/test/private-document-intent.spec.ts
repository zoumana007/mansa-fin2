import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  downloadPrivateDocument,
  PRIVATE_PDF_TAIL_BYTES,
  type PrivatePdfDevice,
} from "../src/services/private-pdf-download";

function fixture(format: "pdf" | "csv", mutate: (phase: string) => void = () => undefined) {
  const session = {
    apiBaseUrl: "https://api.test",
    accessToken: "original-test-token",
    payerWalletId: "wallet",
  };
  const input = {
    url: "https://api.test/private/document",
    fileName: `document.${format}`,
    dialogTitle: "Original title",
    format,
  };
  const created: string[] = [],
    removed: string[] = [];
  const downloaded: { url: string; uri: string; authorization: string }[] = [];
  const shared: { uri: string; title: string }[] = [];
  const device: PrivatePdfDevice = {
    documentDirectory: "file:///original/",
    isSharingAvailable: () => {
      mutate("availability");
      return Promise.resolve(true);
    },
    makeDirectory: (uri) => {
      created.push(uri);
      mutate("directory");
      return Promise.resolve();
    },
    download: (url, uri, authorization) => {
      downloaded.push({ url, uri, authorization });
      mutate("download");
      return Promise.resolve({
        status: 200,
        uri,
        headers: {
          "content-type": format === "pdf" ? "application/pdf" : "text/csv",
          "content-length": "100",
        },
      });
    },
    fileSize: () => {
      mutate("size");
      return Promise.resolve(100);
    },
    readPrefix: () => {
      mutate("prefix");
      return Promise.resolve(format === "pdf" ? "JVBERi0=" : "c2NoZW0=");
    },
    readTail: (_uri, position, length) => {
      assert.equal(position, 0);
      assert.equal(length, 100);
      mutate("tail");
      return Promise.resolve(
        Buffer.from("\nstartxref\n30\n%%EOF\n".padStart(length, " ")).toString("base64"),
      );
    },
    share: (uri, title) => {
      shared.push({ uri, title });
      return Promise.resolve();
    },
    removeDirectory: (uri) => {
      removed.push(uri);
      return Promise.resolve();
    },
  };
  return { session, input, device, created, removed, downloaded, shared };
}

void test("PDF and CSV keep the validated destination, authorization, storage, name and title across every await", async () => {
  for (const format of ["pdf", "csv"] as const) {
    for (const phase of ["availability", "directory", "download", "size", "prefix", "tail"]) {
      const state = fixture(format, (current) => {
        if (phase !== current) return;
        state.input.url = "https://untrusted.test/capture";
        state.input.fileName = "../escape.csv";
        state.input.dialogTitle = "Changed title";
        state.input.format = format === "pdf" ? "csv" : "pdf";
        state.session.apiBaseUrl = "https://untrusted.test";
        state.session.accessToken = "different-user-token";
        state.device.documentDirectory = "file:///different/";
      });
      const uri = await downloadPrivateDocument(state.session, state.input, state.device);
      assert.ok(uri.startsWith(`file:///original/${format}-`));
      assert.ok(uri.endsWith(`/document.${format}`));
      assert.deepEqual(state.downloaded, [
        {
          url: "https://api.test/private/document",
          uri,
          authorization: "Bearer original-test-token",
        },
      ]);
      assert.deepEqual(state.shared, [{ uri, title: "Original title" }]);
      assert.equal(state.removed.length, 0);
    }
  }
});

void test("PDFs with valid headers but missing, invalid or truncated tails never reach sharing", async () => {
  for (const trailer of ["%PDF-1.7", "\nstartxref\n100\n%%EOF\n", "\nstartxref\n30\n%%EO"]) {
    const state = fixture("pdf");
    state.device.readTail = () =>
      Promise.resolve(Buffer.from(trailer.padStart(100, " ")).toString("base64"));
    await assert.rejects(
      downloadPrivateDocument(state.session, state.input, state.device),
      /incomplet/,
    );
    assert.deepEqual(state.removed, state.created);
    assert.equal(state.shared.length, 0);
  }
});

void test("large PDFs only read the final bounded byte range", async () => {
  const state = fixture("pdf");
  const size = 10_000;
  state.device.fileSize = () => Promise.resolve(size);
  state.device.download = (_url, uri) =>
    Promise.resolve({ status: 200, uri, headers: { "content-type": "application/pdf" } });
  state.device.readTail = (_uri, position, length) => {
    assert.equal(position, size - PRIVATE_PDF_TAIL_BYTES);
    assert.equal(length, PRIVATE_PDF_TAIL_BYTES);
    const tail = "\r\nstartxref\r\n9000\r\n%%EOF\r\n".padStart(length, " ");
    return Promise.resolve(Buffer.from(tail).toString("base64"));
  };
  await downloadPrivateDocument(state.session, state.input, state.device);
  assert.equal(state.shared.length, 1);
});

void test("leaving the receipt during download prevents native sharing and removes its copy", async () => {
  let active = true;
  const state = fixture("pdf", (phase) => {
    if (phase === "download") active = false;
  });
  await assert.rejects(
    downloadPrivateDocument(state.session, state.input, state.device, () => active),
    /plus sélectionné/,
  );
  assert.deepEqual(state.removed, state.created);
  assert.equal(state.shared.length, 0);
});

void test("a closed document stops before the next storage, network or sharing action", async () => {
  const phases = ["availability", "directory", "download", "size", "prefix", "tail"];
  for (const format of ["pdf", "csv"] as const) {
    const supportedPhases = format === "pdf" ? phases : phases.slice(0, -1);
    for (const stopAt of ["before", ...supportedPhases]) {
      let active = stopAt !== "before";
      const observed: string[] = [];
      const state = fixture(format, (phase) => {
        observed.push(phase);
        if (phase === stopAt) active = false;
      });
      await assert.rejects(
        downloadPrivateDocument(state.session, state.input, state.device, () => active),
        /plus sélectionné/,
      );
      assert.deepEqual(observed, supportedPhases.slice(0, supportedPhases.indexOf(stopAt) + 1));
      assert.deepEqual(state.removed, state.created);
      assert.equal(state.shared.length, 0);
    }
  }
});

void test("changing requested format after validation cannot disguise a PDF response as a CSV", async () => {
  const state = fixture("csv", () => {
    state.input.format = "pdf";
  });
  state.device.download = (_url, uri) =>
    Promise.resolve({ status: 200, uri, headers: { "content-type": "application/pdf" } });
  state.device.readPrefix = () => Promise.resolve("JVBERi0=");
  await assert.rejects(downloadPrivateDocument(state.session, state.input, state.device), /format/);
  assert.equal(state.shared.length, 0);
  assert.deepEqual(state.removed, state.created);
});

void test("a failed mutated attempt cleans only its captured directory and permits a clean retry", async () => {
  const state = fixture("pdf", (phase) => {
    if (phase === "download") {
      state.input.fileName = "../other.pdf";
      state.device.documentDirectory = "file:///different/";
    }
  });
  state.device.fileSize = () => Promise.resolve(99);
  await assert.rejects(
    downloadPrivateDocument(state.session, state.input, state.device),
    /incomplet/,
  );
  assert.equal(state.created.length, 1);
  assert.deepEqual(state.removed, state.created);
  assert.ok(state.removed[0]?.startsWith("file:///original/pdf-"));
  const retry = fixture("pdf");
  assert.ok(
    (await downloadPrivateDocument(retry.session, retry.input, retry.device)).endsWith(
      "document.pdf",
    ),
  );
});

void test("native sharing metadata is bound to a projected request rather than the caller's mutable format", () => {
  const source = readFileSync(new URL("../src/services/private-pdf.ts", import.meta.url), "utf8");
  assert.ok(source.includes("const request = Object.freeze({"));
  assert.match(source, /downloadPrivateDocument\(\s*session,\s*request,/);
  assert.ok(source.includes("documentDirectory: FileSystem.cacheDirectory"));
  assert.ok(source.includes('request.format === "pdf" ? "com.adobe.pdf"'));
  assert.ok(source.includes('request.format === "pdf" ? "application/pdf"'));
});

void test("statement and invoice adapters forward the screen's revocable sharing guard", () => {
  for (const [file, method] of [
    ["wallet-statement-pdf", "downloadAndSharePrivatePdf"],
    ["wallet-statement-csv", "downloadAndSharePrivateDocument"],
    ["subscription-invoice-pdf", "downloadAndSharePrivatePdf"],
  ] as const) {
    const adapter = readFileSync(new URL(`../src/services/${file}.ts`, import.meta.url), "utf8");
    assert.match(
      adapter,
      new RegExp(`return ${method}\\(\\s*session,[^}]+}\\s*,\\s*canShare,?\\s*\\)`),
    );
  }
  const screen = readFileSync(
    new URL("../src/screens/FinancialDocumentsScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(
    screen,
    /downloadAndShareWalletStatementPdf\(session, selected\.publicReference, current\)/,
  );
  assert.match(
    screen,
    /downloadAndShareSubscriptionInvoicePdf\(\s*session,\s*selected\.subscriptionInvoice\.publicReference,\s*current,/,
  );
});
