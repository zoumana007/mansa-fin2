import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import type { TestContext } from "node:test";

/** Transport fixture, NOT an S3 authorization/encryption implementation. */
export async function startIncidentStorage(t: TestContext) {
  const objects = new Map<string, { bytes: Buffer; type: string; checksum: string }>();
  const server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? "/", "http://localhost");
      if (req.method === "PUT") {
        if (objects.has(url.pathname)) {
          res.writeHead(412).end();
          return;
        }
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(Buffer.from(chunk as Uint8Array));
        const bytes = Buffer.concat(chunks);
        const checksum = createHash("sha256").update(bytes).digest("base64");
        assert.equal(
          req.headers["x-amz-checksum-sha256"] ?? url.searchParams.get("x-amz-checksum-sha256"),
          checksum,
        );
        assert.equal(req.headers["if-none-match"], "*");
        if (objects.has(url.pathname)) {
          res.writeHead(412).end();
          return;
        }
        objects.set(url.pathname, { bytes, type: String(req.headers["content-type"]), checksum });
        res.writeHead(200, { "x-amz-checksum-sha256": checksum }).end();
        return;
      }
      const object = objects.get(url.pathname);
      if (!object) {
        res.writeHead(404).end();
        return;
      }
      res.writeHead(200, {
        "content-type": object.type,
        "content-length": object.bytes.length,
        "x-amz-checksum-sha256": object.checksum,
        "x-amz-server-side-encryption": "AES256",
      });
      res.end(req.method === "HEAD" ? undefined : object.bytes);
    })().catch(() => {
      res.writeHead(500).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address !== null && typeof address !== "string");
  const values = {
    TONTINE_EVIDENCE_STORAGE_ENDPOINT: `http://127.0.0.1:${String(address.port)}`,
    TONTINE_EVIDENCE_STORAGE_BUCKET: "isolated-fixture",
    TONTINE_EVIDENCE_STORAGE_ACCESS_KEY: randomBytes(16).toString("hex"),
    TONTINE_EVIDENCE_STORAGE_SECRET_KEY: randomBytes(32).toString("hex"),
    FINANCIAL_DOCUMENT_STORAGE_ENDPOINT: `http://127.0.0.1:${String(address.port)}`,
    FINANCIAL_DOCUMENT_STORAGE_BUCKET: "isolated-financial-fixture",
    FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY: randomBytes(16).toString("hex"),
    FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY: randomBytes(32).toString("hex"),
  };
  const previous = new Map(Object.keys(values).map((key) => [key, process.env[key]]));
  Object.assign(process.env, values);
  t.after(async () => {
    for (const [key, value] of previous) {
      if (value === undefined) Reflect.deleteProperty(process.env, key);
      else process.env[key] = value;
    }
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      }),
    );
  });
  return { objects };
}
