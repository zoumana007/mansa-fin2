import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { createHash } from "node:crypto";
import { PrivateDocumentStorage } from "../src/document-storage/private-document-storage.js";

const hash = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
const bytes = Buffer.from("%PDF-1.7\nsynthetic private test document\n%%EOF\n");

async function storageFixture(mode = "normal") {
  const objects = new Map<string, Buffer>();
  const types = new Map<string, string>();
  const writes: string[] = [];
  const server = createServer((request, response) => {
    const path = (request.url ?? "").split("?")[0] ?? "";
    void (async () => {
      if (request.method === "PUT") {
        assert.equal(request.headers["if-none-match"], "*");
        assert.equal(request.headers["x-amz-server-side-encryption"], "AES256");
        assert.ok(request.headers.authorization?.startsWith("AWS4-HMAC-SHA256"));
        const chunks: Buffer[] = [];
        for await (const chunk of request) chunks.push(Buffer.from(chunk as Uint8Array));
        const body = Buffer.concat(chunks);
        assert.equal(request.headers["content-length"], String(body.length));
        assert.equal(
          request.headers["x-amz-checksum-sha256"],
          Buffer.from(hash(body), "hex").toString("base64"),
        );
        writes.push(path);
        if (objects.has(path)) {
          response.writeHead(412);
          response.end();
          return;
        }
        if (mode === "denied") {
          response.writeHead(403);
          response.end();
          return;
        }
        objects.set(path, body);
        types.set(path, String(request.headers["content-type"]));
        response.writeHead(mode === "uncertain" ? 412 : 200);
        response.end();
        return;
      }
      const saved = objects.get(path);
      if (request.method !== "GET" || saved === undefined) {
        response.writeHead(404);
        response.end();
        return;
      }
      const served = mode === "corrupt" ? Buffer.from("X".repeat(saved.length)) : saved;
      response.writeHead(200, {
        "content-type": mode === "mime" ? "text/html" : (types.get(path) ?? "application/pdf"),
        "content-length": String(served.length),
        "x-amz-server-side-encryption": mode === "encryption" ? "aws:kms" : "AES256",
        "x-amz-checksum-sha256": Buffer.from(hash(saved), "hex").toString("base64"),
      });
      response.end(served);
    })().catch(() => {
      response.writeHead(500);
      response.end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address !== null && typeof address !== "string");
  const storage = new PrivateDocumentStorage({
    endpoint: `http://127.0.0.1:${String(address.port)}`,
    bucket: "isolated-test",
    accessKeyId: "test-only",
    secretAccessKey: "test-only-not-a-secret",
  });
  return {
    storage,
    writes,
    objects,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) reject(error);
          else resolve();
        });
        server.closeAllConnections();
      }),
  };
}

void test("immutable server PUT binds checksum/encryption/length and verifies bytes through signed GET", async () => {
  const f = await storageFixture();
  try {
    const result = await f.storage.writeImmutableObject(
      "wallet-statements/test/v1/test.pdf",
      bytes,
      "application/pdf",
    );
    assert.deepEqual(result, {
      contentType: "application/pdf",
      byteSize: bytes.length,
      contentHash: hash(bytes),
    });
    assert.equal(f.objects.size, 1);
  } finally {
    await f.close();
  }
});

void test("concurrent same-key writes replay exact bytes; conflicting content never overwrites", async () => {
  const f = await storageFixture();
  try {
    const key = "wallet-statements/test/v1/test.pdf";
    const [first, second] = await Promise.all([
      f.storage.writeImmutableObject(key, bytes, "application/pdf"),
      f.storage.writeImmutableObject(key, bytes, "application/pdf"),
    ]);
    assert.deepEqual(first, second);
    await assert.rejects(
      f.storage.writeImmutableObject(key, Buffer.from("different"), "application/pdf"),
    );
    assert.deepEqual(f.objects.get(`/isolated-test/${key}`), bytes);
    assert.equal(f.objects.size, 1);
  } finally {
    await f.close();
  }
});

void test("uncertain PUT is accepted only after exact verified reread", async () => {
  const f = await storageFixture("uncertain");
  try {
    assert.equal(
      (await f.storage.writeImmutableObject("private/test.pdf", bytes, "application/pdf"))
        .contentHash,
      hash(bytes),
    );
  } finally {
    await f.close();
  }
});

void test("denied storage, corrupt bytes and mismatched metadata cannot produce archive success", async () => {
  for (const mode of ["denied", "corrupt", "mime", "encryption"]) {
    const f = await storageFixture(mode);
    try {
      await assert.rejects(
        f.storage.writeImmutableObject("private/test.pdf", bytes, "application/pdf"),
        (error: Error) => {
          assert.equal(error.message, "Private document could not be verified");
          assert.ok(!error.message.includes("isolated-test"));
          return true;
        },
      );
    } finally {
      await f.close();
    }
  }
});

void test("invalid archive inputs fail before any object write", async () => {
  const f = await storageFixture();
  try {
    for (const key of [
      "../other.pdf",
      "/outside.pdf",
      "a//b.pdf",
      "a?token.pdf",
      "file.csv",
      "x".repeat(501),
    ]) {
      await assert.rejects(f.storage.writeImmutableObject(key, bytes, "application/pdf"));
    }
    await assert.rejects(
      f.storage.writeImmutableObject("private/test.pdf", Buffer.alloc(0), "application/pdf"),
    );
    assert.equal(f.writes.length, 0);
  } finally {
    await f.close();
  }
  const absent = new PrivateDocumentStorage({});
  await assert.rejects(
    absent.writeImmutableObject("private/test.pdf", bytes, "application/pdf"),
    /not configured/,
  );
  const unsafe = new PrivateDocumentStorage({
    endpoint: "http://remote.test",
    bucket: "test",
    accessKeyId: "test-only",
    secretAccessKey: "test-only",
  });
  await assert.rejects(
    unsafe.writeImmutableObject("private/test.pdf", bytes, "application/pdf"),
    /invalid/,
  );
});

void test("server archive preserves CSV bytes and isolates its buffer from caller mutation", async () => {
  const f = await storageFixture();
  try {
    const original = Buffer.from("schema_version,amount\r\n1,900719925474099312345.5\r\n");
    const mutable = Buffer.from(original);
    const pending = f.storage.writeImmutableObject(
      "private/test.csv",
      mutable,
      "text/csv; charset=utf-8",
    );
    mutable.fill(0);
    const result = await pending;
    assert.equal(result.contentHash, hash(original));
    assert.deepEqual(f.objects.get("/isolated-test/private/test.csv"), original);
  } finally {
    await f.close();
  }
});
