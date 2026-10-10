/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registration. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { PrivateDocumentStorage } from "../src/document-storage/private-document-storage.js";

test("private uploads bind integrity, expiry, encryption and non-overwrite headers", async () => {
  const storage = new PrivateDocumentStorage({
    endpoint: "https://storage.example",
    bucket: "evidence",
    accessKeyId: "test-only",
    secretAccessKey: "test-only-not-a-secret",
  });
  const url = new URL(
    await storage.createUploadUrl("incident/document", "image/png", "a".repeat(64), 1024),
  );
  assert.equal(url.searchParams.get("X-Amz-Expires"), "300");
  const headers = url.searchParams.get("X-Amz-SignedHeaders") ?? "";
  assert.ok(headers.includes("if-none-match"));
  assert.ok(headers.includes("content-length"));
  assert.ok(headers.includes("x-amz-server-side-encryption"));
  assert.equal(
    url.searchParams.get("x-amz-checksum-sha256"),
    Buffer.from("a".repeat(64), "hex").toString("base64"),
  );
});

test("absent private storage fails closed for upload and confirmation", async () => {
  const storage = new PrivateDocumentStorage({});
  await assert.rejects(
    storage.createUploadUrl("document", "application/pdf", "a".repeat(64)),
    /not configured/,
  );
  await assert.rejects(storage.getObjectMetadata("document"), /not configured/);
});
