/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registration. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { assertIncidentDocumentContent } from "../src/tontine/tontine-incident-content.js";
import { withSerializationRetry } from "../src/database/serialization-retry.js";

test("incident signatures accept only the declared PDF, PNG or JPEG family", () => {
  for (const [bytes, type] of [
    [Buffer.from("%PDF-1.7\nsynthetic fixture"), "application/pdf"],
    [Buffer.from("%PDF-2.0\r\nsynthetic fixture"), "application/pdf"],
    [Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"],
    [Buffer.from([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg"],
  ] as const) {
    assert.doesNotThrow(() => {
      assertIncidentDocumentContent(bytes, type);
    });
    for (const other of [
      "application/pdf",
      "image/jpeg",
      "image/png",
      "text/html",
      "image/svg+xml",
    ].filter((value) => value !== type))
      assert.throws(() => {
        assertIncidentDocumentContent(bytes, other);
      });
  }
});

test("empty, truncated, disguised and high-bit PDF lookalikes are rejected", () => {
  const masked = Buffer.from("%PDF-1.7\n");
  masked[1] = 0xd0;
  for (const bytes of [
    Buffer.alloc(0),
    Buffer.from("%PDF-1.7"),
    Buffer.from("%PDF-9.9\n"),
    Buffer.from("%PDF-1.7X"),
    Buffer.from("<html>not a document</html>"),
    masked,
  ])
    assert.throws(() => {
      assertIncidentDocumentContent(bytes, "application/pdf");
    });
  assert.throws(() => {
    assertIncidentDocumentContent(Buffer.from([0xff, 0xd8]), "image/jpeg");
  });
  assert.throws(() => {
    assertIncidentDocumentContent(Buffer.from([0x89, 0x50, 0x4e, 0x47]), "image/png");
  });
});

test("serialization retries are bounded to three attempts and preserve other errors", async () => {
  let attempts = 0;
  assert.equal(
    await withSerializationRetry(() => {
      attempts++;
      return attempts < 3
        ? Promise.reject(Object.assign(new Error("serialization conflict"), { code: "P2034" }))
        : Promise.resolve("confirmed");
    }),
    "confirmed",
  );
  assert.equal(attempts, 3);
  attempts = 0;
  await assert.rejects(
    withSerializationRetry(() => {
      attempts++;
      return Promise.reject(Object.assign(new Error("serialization conflict"), { code: "P2034" }));
    }),
  );
  assert.equal(attempts, 3);
  attempts = 0;
  const failure = new Error("provider error");
  await assert.rejects(
    withSerializationRetry(() => {
      attempts++;
      return Promise.reject(failure);
    }),
    (error) => error === failure,
  );
  assert.equal(attempts, 1);
});
