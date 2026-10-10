/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registration. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { downloadClientTontineIncidentEvidence } from "../src/api/tontine-incident-download";
import {
  shareIncidentEvidence,
  type IncidentDownloadDevice,
} from "../src/services/tontine-incident-download";

const session = {
  accessToken: "test-token",
  apiBaseUrl: "https://api.mansa.test/",
  payerWalletId: "wallet",
};
function response(type = "application/pdf", size = "4", status = 200) {
  return new Response(new Uint8Array([1, 2, 3, 4]), {
    status,
    headers: { "content-type": type, "content-length": size },
  });
}

test("incident downloads use the exact authenticated, encoded API route for all supported file types", async () => {
  for (const [type, extension] of [
    ["application/pdf", "pdf"],
    ["image/jpeg", "jpg"],
    ["image/png", "png"],
  ]) {
    const fetcher = ((url: URL | RequestInfo, init?: RequestInit) => {
      assert.equal(
        url,
        "https://api.mansa.test/v1/tontines/group%2Fid/member-incidents/incident%20id/evidence/proof%3Fid/download",
      );
      assert.ok(init);
      assert.equal(new Headers(init.headers).get("authorization"), "Bearer test-token");
      assert.equal(init.redirect, "error");
      assert.equal(init.cache, "no-store");
      assert.equal(init.credentials, "omit");
      assert.ok(init.signal);
      return Promise.resolve(response(type));
    }) as typeof fetch;
    const file = await downloadClientTontineIncidentEvidence(
      session,
      "group/id",
      "incident id",
      "proof?id",
      fetcher,
    );
    assert.equal(file.extension, extension);
    assert.equal(file.contentType, type);
    assert.equal(file.bytes.length, 4);
  }
});

test("invalid destinations never receive a token; unavailable, oversized or truncated files and redirects are rejected", async () => {
  let calls = 0;
  const fetcher = (() => {
    calls++;
    return Promise.resolve(response());
  }) as typeof fetch;
  for (const apiBaseUrl of [
    "http://api.mansa.test",
    "https://user:password@api.mansa.test",
    "file:///private",
  ])
    await assert.rejects(
      downloadClientTontineIncidentEvidence({ ...session, apiBaseUrl }, "g", "i", "e", fetcher),
    );
  assert.equal(calls, 0);
  for (const file of [
    response("text/html"),
    response("application/pdf", "0"),
    response("application/pdf", "10485761"),
    response("application/pdf", "5"),
    response("application/pdf", "4", 403),
    response("application/pdf", "4", 404),
  ]) {
    await assert.rejects(
      downloadClientTontineIncidentEvidence(session, "g", "i", "e", () => Promise.resolve(file)),
    );
  }
  const redirected = response();
  Object.defineProperty(redirected, "redirected", { value: true });
  await assert.rejects(
    downloadClientTontineIncidentEvidence(session, "g", "i", "e", () =>
      Promise.resolve(redirected),
    ),
  );
});

test("temporary evidence copies are deleted after sharing or cancellation, including share failure", async () => {
  for (const scenario of [
    "success",
    "share-failure",
    "cancel-before-create",
    "cancel-before-share",
  ]) {
    const calls = { created: 0, shared: 0, disposed: 0 };
    let current = true;
    const device: IncidentDownloadDevice = {
      available: () => Promise.resolve(true),
      create: (bytes, extension) => {
        assert.equal(bytes.length, 4);
        assert.equal(extension, "pdf");
        calls.created++;
        if (scenario === "cancel-before-share") current = false;
        return Promise.resolve({
          uri: "file:///private-cache/document.pdf",
          dispose: () => {
            calls.disposed++;
            return Promise.resolve();
          },
        });
      },
      share: () => {
        calls.shared++;
        return scenario === "share-failure"
          ? Promise.reject(new Error("share failed"))
          : Promise.resolve();
      },
    };
    const fetcher = (() => {
      if (scenario === "cancel-before-create") current = false;
      return Promise.resolve(response());
    }) as typeof fetch;
    const task = shareIncidentEvidence(session, "g", "i", "e", device, () => current, fetcher);
    if (scenario === "share-failure") await assert.rejects(task, /share failed/);
    else await task;
    assert.equal(calls.created, scenario === "cancel-before-create" ? 0 : 1);
    assert.equal(calls.disposed, calls.created);
    assert.equal(calls.shared, scenario.startsWith("cancel") ? 0 : 1);
  }
});

test("unavailable native sharing or an obsolete session never downloads or creates a file", async () => {
  let downloads = 0;
  const device: IncidentDownloadDevice = {
    available: () => Promise.resolve(false),
    create: () => Promise.reject(new Error("must not create")),
    share: () => Promise.reject(new Error("must not share")),
  };
  const fetcher = (() => {
    downloads++;
    return Promise.resolve(response());
  }) as typeof fetch;
  await shareIncidentEvidence(session, "g", "i", "e", device, () => false, fetcher);
  await assert.rejects(shareIncidentEvidence(session, "g", "i", "e", device, () => true, fetcher));
  assert.equal(downloads, 0);
});
