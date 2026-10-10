/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registration. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import "reflect-metadata";
import { TontineController } from "../src/tontine/tontine.controller.js";
import {
  AUTHENTICATED_ONLY_KEY,
  MFA_REQUIRED_KEY,
  REQUIRED_PERMISSIONS_KEY,
} from "../src/security/access.decorators.js";
import { TONTINE_PERMISSIONS } from "../src/tontine/permissions.js";
import { PrivateDocumentStorage } from "../src/document-storage/private-document-storage.js";
import { TontineIncidentDocumentService } from "../src/tontine/tontine-incident-document.service.js";

const bytes = Buffer.from("%PDF-1.7\nsynthetic private evidence");
const expected = {
  contentType: "application/pdf",
  byteSize: bytes.length,
  contentHash: createHash("sha256").update(bytes).digest("hex"),
};

/* eslint-disable @typescript-eslint/unbound-method -- Inspect decorator metadata; never invoke these methods. */
test("download controller requires authentication, compliance permission and MFA for review", () => {
  assert.equal(Reflect.getMetadata(AUTHENTICATED_ONLY_KEY, TontineController), true);
  const review = TontineController.prototype.downloadIncidentEvidenceForReview;
  assert.equal(Reflect.getMetadata(MFA_REQUIRED_KEY, review), true);
  assert.deepEqual(Reflect.getMetadata(REQUIRED_PERMISSIONS_KEY, review), [
    TONTINE_PERMISSIONS.complianceReview,
  ]);
  for (const handler of [review, TontineController.prototype.downloadIncidentEvidence]) {
    const headers = Reflect.getMetadata("__headers__", handler) as {
      name: string;
      value: string;
    }[];
    assert.ok(
      headers.some(({ name, value }) => name === "Cache-Control" && value === "private, no-store"),
    );
    assert.ok(
      headers.some(({ name, value }) => name === "X-Content-Type-Options" && value === "nosniff"),
    );
  }
});
/* eslint-enable @typescript-eslint/unbound-method */

test("private download checks actual bytes, metadata and closes streams without leaking keys", async () => {
  for (const scenario of [
    "valid",
    "hash",
    "size",
    "type",
    "encryption",
    "checksum",
    "overflow",
    "provider",
  ]) {
    const storage = new PrivateDocumentStorage({
      endpoint: "https://storage.example",
      bucket: "private",
      accessKeyId: "test-only",
      secretAccessKey: "test-only",
    });
    const body = Readable.from([
      scenario === "hash"
        ? Buffer.alloc(bytes.length)
        : scenario === "overflow"
          ? Buffer.concat([bytes, bytes])
          : bytes,
    ]);
    (storage as unknown as { client: { send: () => Promise<unknown> } }).client = {
      send: () =>
        scenario === "provider"
          ? Promise.reject(new Error("private-bucket/private-key"))
          : Promise.resolve({
              Body: body,
              ContentType: scenario === "type" ? "text/html" : expected.contentType,
              ContentLength: scenario === "size" ? bytes.length - 1 : bytes.length,
              ServerSideEncryption: scenario === "encryption" ? undefined : "AES256",
              ChecksumSHA256:
                scenario === "checksum"
                  ? "bad"
                  : Buffer.from(expected.contentHash, "hex").toString("base64"),
            }),
    };
    if (scenario === "valid")
      assert.deepEqual(await storage.readVerifiedObject("private-key", expected), bytes);
    else
      await assert.rejects(storage.readVerifiedObject("private-key", expected), (error: Error) => {
        assert.equal(error.message, "Private document could not be verified");
        return true;
      });
    if (scenario !== "provider") assert.equal(body.destroyed, true);
  }
  await assert.rejects(
    new PrivateDocumentStorage({}).readVerifiedObject("key", expected),
    /not configured/,
  );
});

function fixture() {
  const state = {
    missing: false,
    document: true,
    attached: true,
    confirmed: true,
    wrongIncident: false,
    storageFailure: false,
    auditFailure: false,
    malformedContent: false,
  };
  const calls = { reads: 0, audits: 0 };
  const prisma = {
    tontineMemberIncident: {
      findFirst: (args: unknown) => {
        assert.deepEqual(args, {
          where: { publicReference: "incident", tontine: { publicReference: "group" } },
          select: {
            id: true,
            tontineId: true,
            status: true,
            reportedByUserId: true,
            tontine: { select: { creatorUserId: true } },
            member: { select: { userId: true } },
          },
        });
        return Promise.resolve(
          state.missing
            ? null
            : {
                id: "incident-id",
                tontineId: "group-id",
                status: "APPROVED",
                reportedByUserId: "reporter",
                tontine: { creatorUserId: "creator" },
                member: { userId: "member" },
              },
        );
      },
    },
    tontineMemberIncidentEvidence: {
      findFirst: (args: unknown) => {
        assert.deepEqual(args, {
          where: { publicReference: "proof", incidentId: "incident-id" },
          select: { document: true },
        });
        return Promise.resolve({
          document: !state.document
            ? null
            : {
                ...expected,
                byteSize: BigInt(expected.byteSize),
                storageKey: "private-key",
                incidentId: state.wrongIncident ? "other" : "incident-id",
                status: state.attached ? "ATTACHED" : "UPLOADED",
                confirmedAt: state.confirmed ? new Date(0) : null,
              },
        });
      },
    },
    tontineAudit: {
      create: (args: unknown) => {
        calls.audits++;
        assert.ok(!JSON.stringify(args).includes("private-key"));
        return state.auditFailure ? Promise.reject(new Error("audit failed")) : Promise.resolve({});
      },
    },
  };
  const storage = {
    readVerifiedObject: (key: string, metadata: unknown) => {
      calls.reads++;
      assert.equal(key, "private-key");
      assert.deepEqual(metadata, expected);
      return state.storageFailure
        ? Promise.reject(new Error("verification failed"))
        : Promise.resolve(state.malformedContent ? Buffer.alloc(bytes.length) : bytes);
    },
  };
  const service = new TontineIncidentDocumentService(prisma as never, storage as never);
  return { state, calls, service };
}

test("only incident participants or explicit compliance review may read confirmed attached evidence, including closed cases", async () => {
  for (const user of ["reporter", "member", "creator"]) {
    const { service, calls } = fixture();
    assert.deepEqual(await service.downloadEvidence(user, "group", "incident", "proof"), {
      bytes,
      contentType: "application/pdf",
      filename: "mansa-justificatif-tontine.pdf",
    });
    assert.deepEqual(calls, { reads: 1, audits: 1 });
  }
  const { service, calls } = fixture();
  await assert.rejects(
    service.downloadEvidence("outsider", "group", "incident", "proof"),
    /unavailable/,
  );
  assert.deepEqual(calls, { reads: 0, audits: 0 });
  await service.downloadEvidence("reviewer", "group", "incident", "proof", true);
  assert.deepEqual(calls, { reads: 1, audits: 1 });
});

test("missing, legacy, unconfirmed, unlinked and unauditable documents never return a file", async () => {
  for (const condition of [
    "missing",
    "document",
    "attached",
    "confirmed",
    "wrongIncident",
    "storageFailure",
    "auditFailure",
  ] as const) {
    const { service, state, calls } = fixture();
    state[condition] = ["missing", "wrongIncident", "storageFailure", "auditFailure"].includes(
      condition,
    );
    await assert.rejects(service.downloadEvidence("reporter", "group", "incident", "proof"));
    if (!["storageFailure", "auditFailure"].includes(condition)) assert.equal(calls.reads, 0);
    if (condition === "storageFailure") assert.equal(calls.audits, 0);
  }
});
test("a previously attached disguised file cannot be downloaded or produce a success audit", async () => {
  const f = fixture();
  f.state.malformedContent = true;
  await assert.rejects(
    f.service.downloadEvidence("reporter", "group", "incident", "proof"),
    /declared type/,
  );
  assert.equal(f.calls.reads, 1);
  assert.equal(f.calls.audits, 0);
});
