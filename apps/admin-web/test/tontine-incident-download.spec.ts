/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registration. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import {
  downloadTontineIncidentEvidenceForReview,
  saveIncidentEvidence,
} from "../src/tontine/tontine-incident-download";
import { visibleAdminSections } from "../src/auth/access-policy";

const session = {
  accessToken: "review-token",
  apiBaseUrl: "https://api.mansa.test/",
  access: {
    authenticated: true,
    mfaVerified: true,
    permissions: new Set(["tontine.compliance.review"]),
  },
};
const response = (type = "image/png", length = "3", status = 200) =>
  new Response(new Uint8Array([1, 2, 3]), {
    status,
    headers: { "content-type": type, "content-length": length },
  });

test("Control removes the temporary anchor and revokes its Blob URL even if download initiation fails", (context) => {
  let revoked = 0,
    removed = 0;
  context.mock.method(URL, "createObjectURL", () => "blob:test-evidence");
  context.mock.method(URL, "revokeObjectURL", (url: string) => {
    assert.equal(url, "blob:test-evidence");
    revoked++;
  });
  const previous = Object.getOwnPropertyDescriptor(globalThis, "document");
  try {
    for (const fail of [false, true]) {
      const link = {
        href: "",
        download: "",
        remove: () => {
          removed++;
        },
        click: () => {
          if (fail) throw new Error("download failed");
        },
      };
      Object.defineProperty(globalThis, "document", {
        configurable: true,
        value: {
          createElement: () => link,
          body: { append: () => undefined },
        },
      });
      const save = () => {
        saveIncidentEvidence({
          blob: new Blob(["evidence"]),
          filename: "mansa-justificatif-tontine.pdf",
        });
      };
      if (fail) assert.throws(save, /download failed/);
      else save();
      assert.equal(link.href, "blob:test-evidence");
      assert.equal(link.download, "mansa-justificatif-tontine.pdf");
    }
    assert.equal(revoked, 2);
    assert.equal(removed, 2);
  } finally {
    if (previous) Object.defineProperty(globalThis, "document", previous);
    else Reflect.deleteProperty(globalThis, "document");
  }
});

test("Control downloads through the MFA compliance route and creates an attachment, not a storage link", async () => {
  const fetcher = ((url: URL | RequestInfo, init?: RequestInit) => {
    assert.equal(
      url,
      "https://api.mansa.test/v1/tontines/g%2Fid/member-incidents/i%20id/evidence/e%3Fid/download/review",
    );
    assert.ok(init);
    assert.equal(new Headers(init.headers).get("authorization"), "Bearer review-token");
    assert.equal(init.redirect, "error");
    assert.equal(init.cache, "no-store");
    assert.equal(init.credentials, "omit");
    return Promise.resolve(response());
  }) as typeof fetch;
  const file = await downloadTontineIncidentEvidenceForReview(
    session,
    "g/id",
    "i id",
    "e?id",
    fetcher,
  );
  assert.equal(file.filename, "mansa-justificatif-tontine.png");
  assert.equal(file.blob.size, 3);
  assert.equal(file.blob.type, "image/png");
});

test("Control refuses missing authentication, MFA or compliance permission before any network call", async () => {
  let calls = 0;
  const fetcher = (() => {
    calls++;
    return Promise.resolve(response());
  }) as typeof fetch;
  for (const access of [
    { ...session.access, authenticated: false },
    { ...session.access, mfaVerified: false },
    { ...session.access, permissions: new Set(["tontine.admin.resolve_dispute"]) },
  ]) {
    await assert.rejects(
      downloadTontineIncidentEvidenceForReview({ ...session, access }, "g", "i", "e", fetcher),
    );
    assert.ok(!visibleAdminSections(access).includes("Incidents Tontine"));
  }
  assert.equal(calls, 0);
  assert.ok(visibleAdminSections(session.access).includes("Incidents Tontine"));
});

test("Control rejects invalid destinations, unsupported formats, errors and incomplete files", async () => {
  let calls = 0;
  const fetcher = (() => {
    calls++;
    return Promise.resolve(response());
  }) as typeof fetch;
  await assert.rejects(
    downloadTontineIncidentEvidenceForReview(
      { ...session, apiBaseUrl: "http://external.test" },
      "g",
      "i",
      "e",
      fetcher,
    ),
  );
  assert.equal(calls, 0);
  for (const file of [
    response("text/html"),
    response("image/png", "0"),
    response("image/png", "10485761"),
    response("image/png", "4"),
    response("image/png", "3", 404),
  ])
    await assert.rejects(
      downloadTontineIncidentEvidenceForReview(session, "g", "i", "e", () => Promise.resolve(file)),
    );
});

test("Client and Control evidence download buttons are connected to their protected flows", () => {
  const workspace = readFileSync(
    new URL("../src/components/TontineIncidentEvidenceWorkspace.tsx", import.meta.url),
    "utf8",
  );
  assert.match(workspace, /downloadTontineIncidentEvidenceForReview/);
  assert.match(workspace, /current\.current === scope\) saveIncidentEvidence/);
  const shell = readFileSync(
    new URL("../src/components/LockedAdminShell.tsx", import.meta.url),
    "utf8",
  );
  assert.match(shell, /permissions\.has\("tontine\.compliance\.review"\)/);
  const mobile = readFileSync(
    new URL("../../client-mobile/src/screens/TontineEvidenceScreen.tsx", import.meta.url),
    "utf8",
  );
  assert.match(mobile, /shareIncidentEvidence/);
  assert.match(mobile, /currentScope\.current === scope/);
});
