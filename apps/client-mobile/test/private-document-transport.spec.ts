import assert from "node:assert/strict";
import test from "node:test";
import { streamPrivateDocument } from "../src/services/private-document-transport";
import { PRIVATE_DOCUMENT_MAX_BYTES } from "../src/services/private-pdf-download";

const request = {
  url: "https://api.mansa.test/receipt",
  uri: "file:///cache/receipt.pdf",
  authorization: "Bearer fixture",
  format: "pdf",
} as const;
const headers = new Headers({ "content-type": "application/pdf" });
const bytes = new TextEncoder().encode("%PDF-1.7");

function sink() {
  let written = 0;
  let closed = 0;
  return {
    written: () => written,
    closed: () => closed,
    open: (uri: string) => {
      assert.equal(uri, request.uri);
      return {
        write: (chunk: Uint8Array) => {
          written += chunk.byteLength;
        },
        close: () => {
          closed++;
        },
      };
    },
  };
}

void test("receipt transport refuses redirects, disables cache and writes only the requested response", async () => {
  const file = sink();
  const result = await streamPrivateDocument(
    request,
    (_url, init) => {
      assert.equal(init.redirect, "error");
      assert.equal(init.cache, "no-store");
      assert.equal(init.credentials, "omit");
      assert.equal(new Headers(init.headers).get("authorization"), request.authorization);
      assert.equal(new Headers(init.headers).get("cache-control"), "no-store, no-cache");
      return Promise.resolve({
        status: 200,
        headers,
        url: request.url,
        redirected: false,
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(bytes);
            controller.close();
          },
        }),
      });
    },
    file.open,
  );
  assert.equal(result.uri, request.uri);
  assert.equal(file.written(), bytes.length);
  assert.equal(file.closed(), 1);
  for (const [url, redirected] of [
    [request.url, true],
    ["https://other.test/receipt", false],
  ] as const) {
    await assert.rejects(
      streamPrivateDocument(
        request,
        () => Promise.resolve({ status: 200, headers, url, redirected, body: null }),
        file.open,
      ),
      /vérifié/u,
    );
  }
  assert.equal(file.written(), bytes.length);
});

void test("transport stops an undeclared oversized response before the excess reaches disk", async () => {
  const file = sink();
  const block = new Uint8Array(1024 * 1024);
  let cancelled = false;
  await assert.rejects(
    streamPrivateDocument(
      request,
      () =>
        Promise.resolve({
          status: 200,
          headers,
          url: request.url,
          redirected: false,
          body: new ReadableStream({
            pull(controller) {
              controller.enqueue(block);
            },
            cancel() {
              cancelled = true;
            },
          }),
        }),
      file.open,
    ),
    /taille/u,
  );
  assert.equal(file.written(), PRIVATE_DOCUMENT_MAX_BYTES);
  assert.equal(file.closed(), 1);
  assert.equal(cancelled, true);
});

void test("body deadline closes a partial file and prevents late writes", async () => {
  const file = sink();
  let cancelled = false;
  await assert.rejects(
    streamPrivateDocument(
      request,
      () =>
        Promise.resolve({
          status: 200,
          headers,
          url: request.url,
          redirected: false,
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(bytes);
            },
            cancel() {
              cancelled = true;
            },
          }),
        }),
      file.open,
      () => true,
      30,
    ),
    /trop de temps/u,
  );
  assert.equal(file.written(), bytes.length);
  assert.equal(file.closed(), 1);
  assert.equal(cancelled, true);
});

void test("revoked selection prevents writing a delayed response", async () => {
  const file = sink();
  let active = true;
  await assert.rejects(
    streamPrivateDocument(
      request,
      () =>
        Promise.resolve({
          status: 200,
          headers,
          url: request.url,
          redirected: false,
          body: new ReadableStream({
            pull(controller) {
              active = false;
              controller.enqueue(bytes);
              controller.close();
            },
          }),
        }),
      file.open,
      () => active,
    ),
    /plus sélectionné/u,
  );
  assert.equal(file.written(), 0);
  assert.equal(file.closed(), 0);
});
