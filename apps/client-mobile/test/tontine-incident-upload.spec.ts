import assert from "node:assert/strict";
import { test } from "node:test";
import {
  submitIncidentDocument,
  type IncidentDocumentSelection,
} from "../src/services/tontine-incident-upload";

const session = {
  accessToken: "session-only-for-api",
  apiBaseUrl: "https://api.example.test",
  payerWalletId: "wallet",
};
const documentReference = `tnid_${"a".repeat(32)}`;
function fixture() {
  const state = {
    failure: "",
    status: "UPLOADED",
    persisted: true,
    uploaded: true,
    url: "https://private-storage.example/object?signature=test",
    expired: false,
    extraHeader: false,
    actualSize: 3,
    mime: "application/pdf",
    size: 3,
  };
  const calls: string[] = [];
  let removed = 0;
  const file: IncidentDocumentSelection = {
    name: "private-original.pdf",
    contentType: state.mime,
    byteSize: state.size,
    read: () => Promise.resolve(new Uint8Array(state.actualSize)),
    dispose: () => {
      removed++;
      return Promise.resolve();
    },
  };
  const fetcher: typeof fetch = async (input, init) => {
    await Promise.resolve();
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    assert.ok(url.startsWith(session.apiBaseUrl));
    assert.ok(url.includes("/tontines/group%2Freference/member-incidents/incident%2Freference/"));
    const step = url.endsWith("/documents/upload")
      ? "prepare"
      : url.endsWith("/confirm")
        ? "confirm"
        : init?.method === "POST"
          ? "attach"
          : "list";
    calls.push(step);
    assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${session.accessToken}`);
    if (state.failure === step)
      return new Response(JSON.stringify({ message: "rejected" }), { status: 409 });
    let payload: unknown;
    if (step === "prepare") {
      assert.equal(typeof init?.body, "string");
      assert.deepEqual(JSON.parse(init?.body as string), {
        contentHash: "a".repeat(64),
        contentType: file.contentType,
        byteSize: file.byteSize,
      });
      payload = {
        documentReference,
        uploadUrl: state.url,
        expiresAt: state.expired ? "2000-01-01" : "2099-01-01",
        method: "PUT",
        status: "PENDING_UPLOAD",
        headers: {
          "Content-Type": file.contentType,
          "x-amz-checksum-sha256": Buffer.from("a".repeat(64), "hex").toString("base64"),
          "x-amz-server-side-encryption": "AES256",
          "If-None-Match": "*",
          ...(state.extraHeader ? { Authorization: "forbidden" } : {}),
        },
      };
    } else if (step === "confirm") payload = { documentReference, status: state.status };
    else if (step === "attach") {
      assert.equal(typeof init?.body, "string");
      assert.deepEqual(JSON.parse(init?.body as string), {
        secureDocumentReference: documentReference,
        description: "Preuve",
      });
      payload = { publicReference: "evidence" };
    } else
      payload = state.persisted
        ? [{ publicReference: "evidence", secureDocumentReference: documentReference }]
        : [];
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  const upload: typeof fetch = async (input, init) => {
    await Promise.resolve();
    calls.push("put");
    assert.equal(
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url,
      state.url,
    );
    assert.equal(init?.method, "PUT");
    assert.equal(init.credentials, "omit");
    assert.equal(new Headers(init.headers).has("authorization"), false);
    assert.ok(init.body instanceof ArrayBuffer);
    assert.equal(init.body.byteLength, 3);
    return new Response(null, { status: state.uploaded ? 200 : 403 });
  };
  const run = async () => {
    const original = globalThis.fetch;
    globalThis.fetch = fetcher;
    try {
      return await submitIncidentDocument(
        session,
        "group/reference",
        "incident/reference",
        file,
        { digest: () => Promise.resolve("a".repeat(64)), upload },
        " Preuve ",
      );
    } finally {
      globalThis.fetch = original;
    }
  };
  return { state, calls, file, run, removed: () => removed };
}

void test("incident upload confirms each persisted step and sends no session to storage", async () => {
  const f = fixture();
  assert.equal((await f.run())[0]?.publicReference, "evidence");
  assert.deepEqual(f.calls, ["prepare", "put", "confirm", "attach", "list"]);
  assert.equal(f.removed(), 1);
});
void test("invalid formats, oversized files and changed bytes cannot prepare an upload", async () => {
  for (const variant of ["type", "size", "changed"]) {
    const f = fixture();
    if (variant === "type") f.file.contentType = "image/svg+xml";
    if (variant === "size") f.file.byteSize = 10 * 1024 * 1024 + 1;
    if (variant === "changed") f.state.actualSize = 4;
    await assert.rejects(f.run());
    assert.deepEqual(f.calls, []);
    assert.equal(f.removed(), 1);
  }
});
void test("failed preparation, PUT, confirmation and attachment stop the chain and clean the copy", async () => {
  for (const step of ["prepare", "put", "confirm", "attach"]) {
    const f = fixture();
    if (step === "put") f.state.uploaded = false;
    else f.state.failure = step;
    await assert.rejects(f.run());
    assert.equal(f.calls.at(-1), step);
    assert.equal(f.removed(), 1);
  }
});
void test("unconfirmed or missing persisted evidence never displays success", async () => {
  const unconfirmed = fixture();
  unconfirmed.state.status = "PENDING_UPLOAD";
  await assert.rejects(unconfirmed.run(), /Confirmation/);
  assert.equal(unconfirmed.calls.includes("attach"), false);
  const absent = fixture();
  absent.state.persisted = false;
  await assert.rejects(absent.run(), /persistante/);
  assert.equal(absent.removed(), 1);
});
void test("expired links, unsafe URLs and injected headers cannot receive private bytes", async () => {
  for (const variant of ["expired", "url", "credentials", "headers"]) {
    const f = fixture();
    if (variant === "expired") f.state.expired = true;
    if (variant === "url") f.state.url = "http://remote.example/object";
    if (variant === "credentials") f.state.url = "https://user:password@storage.example/object";
    if (variant === "headers") f.state.extraHeader = true;
    await assert.rejects(f.run());
    assert.deepEqual(f.calls, ["prepare"]);
    assert.equal(f.removed(), 1);
  }
});
