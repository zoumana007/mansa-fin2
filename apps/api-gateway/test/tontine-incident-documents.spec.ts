import assert from "node:assert/strict";
import test from "node:test";
import { TontineIncidentDocumentService } from "../src/tontine/tontine-incident-document.service.js";
import { TontineService } from "../src/tontine/tontine.service.js";

const reference = `tnid_${"a".repeat(32)}`;
const input = { contentType: "image/png", contentHash: "a".repeat(64), byteSize: 1024 };
function fixture() {
  const state = {
    incidentStatus: "EVIDENCE_REQUIRED",
    found: true,
    owner: "reporter",
    documentStatus: "PENDING_UPLOAD",
    expiry: new Date("2099-01-01"),
    claim: 1,
    failStorage: false,
    metadata: {
      contentType: input.contentType,
      byteSize: input.byteSize,
      checksumSha256: Buffer.from(input.contentHash, "hex").toString("base64"),
      encryption: "AES256",
    },
    existing: null as {
      publicReference: string;
      secureDocumentReference: string;
      description: string | null;
      submittedAt: Date;
      submittedByUserId: string;
    } | null,
  };
  const calls = { signed: 0, head: 0, registered: 0, confirmed: 0, evidence: 0, audit: 0 };
  const incident = () => ({
    id: "incident",
    tontineId: "group",
    status: state.incidentStatus,
    reportedByUserId: "reporter",
    tontine: { creatorUserId: "creator" },
    member: { userId: "member" },
  });
  const document = () => ({
    id: "document",
    publicReference: reference,
    incidentId: "incident",
    uploadedByUserId: state.owner,
    status: state.documentStatus,
    storageKey: "tontine-incidents/incident/object",
    contentHash: input.contentHash,
    contentType: input.contentType,
    byteSize: BigInt(input.byteSize),
    uploadExpiresAt: state.expiry,
    confirmedAt: state.documentStatus === "PENDING_UPLOAD" ? null : new Date(0),
  });
  const database = {
    tontineMemberIncident: { findFirst: () => Promise.resolve(state.found ? incident() : null) },
    tontineIncidentDocument: {
      create: (args: {
        data: {
          storageKey: string;
          uploadedByUserId: string;
          byteSize: bigint;
          contentHash: string;
        };
      }) => {
        calls.registered++;
        assert.match(args.data.storageKey, /^tontine-incidents\/incident\/tnid_[a-f0-9]{32}$/);
        assert.equal(args.data.uploadedByUserId, "reporter");
        assert.equal(args.data.byteSize, 1024n);
        assert.equal(args.data.contentHash, input.contentHash);
        return Promise.resolve({});
      },
      findFirst: (args: {
        where: {
          uploadedByUserId: string;
          incidentId?: string;
          status?: { in: string[] };
          incident?: { publicReference: string; tontine: { publicReference: string } };
        };
      }) => {
        if (args.where.incident !== undefined)
          assert.deepEqual(args.where.incident, {
            publicReference: "incident-ref",
            tontine: { publicReference: "group-ref" },
          });
        else assert.equal(args.where.incidentId, "incident");
        const visible =
          state.found &&
          args.where.uploadedByUserId === state.owner &&
          (args.where.status === undefined || args.where.status.in.includes(state.documentStatus));
        return Promise.resolve(visible ? document() : null);
      },
      updateMany: (args: { where: { status: string }; data: { status: string } }) => {
        assert.equal(args.where.status, state.documentStatus);
        if (state.claim === 1) {
          state.documentStatus = args.data.status;
          calls.confirmed++;
        }
        return Promise.resolve({ count: state.claim });
      },
    },
    tontineMemberIncidentEvidence: {
      findUnique: () => Promise.resolve(state.existing),
      create: (args: {
        data: { documentId: string; secureDocumentReference: string; description: string | null };
      }) => {
        assert.equal(args.data.documentId, "document");
        assert.equal(args.data.secureDocumentReference, reference);
        calls.evidence++;
        return Promise.resolve({
          publicReference: "evidence",
          secureDocumentReference: reference,
          description: args.data.description,
          submittedAt: new Date(0),
        });
      },
    },
    tontineAudit: {
      create: () => {
        calls.audit++;
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    ...database,
    $transaction: (operation: (client: typeof database) => Promise<unknown>) => operation(database),
  };
  const storage = {
    createUploadUrl: (key: string, type: string, hash: string, size: number) => {
      calls.signed++;
      if (state.failStorage) throw new Error("storage unavailable");
      assert.match(key, /^tontine-incidents\/incident\//);
      assert.deepEqual([type, hash, size], [input.contentType, input.contentHash, input.byteSize]);
      return Promise.resolve("https://storage.example.test/signed");
    },
    getObjectMetadata: () => {
      calls.head++;
      return Promise.resolve(state.metadata);
    },
  };
  const uploads = new TontineIncidentDocumentService(prisma as never, storage as never);
  const tontines = new TontineService(prisma as never, {} as never, {} as never);
  const prepare = (actor = "reporter") =>
    uploads.prepareUpload(actor, "group-ref", "incident-ref", input);
  const confirm = (actor = "reporter") =>
    uploads.confirmUpload(actor, "group-ref", "incident-ref", reference);
  const attach = (description?: string) =>
    tontines.attachMemberIncidentEvidence(
      "reporter",
      "group-ref",
      "incident-ref",
      reference,
      description,
    );
  return { state, calls, uploads, tontines, prepare, confirm, attach };
}
void test("upload preparation persists scoped immutable metadata and returns only an expiring private PUT", async () => {
  const f = fixture();
  const result = await f.prepare();
  assert.match(result.documentReference, /^tnid_[a-f0-9]{32}$/);
  assert.equal(result.method, "PUT");
  assert.equal(result.status, "PENDING_UPLOAD");
  assert.equal(result.headers["If-None-Match"], "*");
  assert.equal(result.headers["x-amz-server-side-encryption"], "AES256");
  assert.equal("storageKey" in result, false);
  assert.equal("contentHash" in result, false);
  assert.equal(f.calls.registered, 1);
  assert.equal(f.calls.audit, 1);
});
void test("outsiders, missing incidents and closed cases cannot obtain upload URLs", async () => {
  const f = fixture();
  await assert.rejects(f.prepare("outsider"));
  f.state.found = false;
  await assert.rejects(f.prepare());
  f.state.found = true;
  f.state.incidentStatus = "CLOSED";
  await assert.rejects(f.prepare());
  assert.equal(f.calls.signed, 0);
  assert.equal(f.calls.registered, 0);
});
void test("unsupported active formats, invalid hashes and excessive sizes cannot be registered", async () => {
  const f = fixture();
  for (const invalid of [
    { ...input, contentType: "image/svg+xml" },
    { ...input, contentType: "text/html" },
    { ...input, contentHash: "A".repeat(64) },
    { ...input, byteSize: 0 },
    { ...input, byteSize: 10 * 1024 * 1024 + 1 },
    { ...input, byteSize: 1.5 },
  ])
    await assert.rejects(f.uploads.prepareUpload("reporter", "group-ref", "incident-ref", invalid));
  assert.equal(f.calls.signed, 0);
  assert.equal(f.calls.registered, 0);
});
void test("unconfigured or failed storage cannot create a pretend document", async () => {
  const f = fixture();
  f.state.failStorage = true;
  await assert.rejects(f.prepare());
  assert.equal(f.calls.registered, 0);
  assert.equal(f.calls.audit, 0);
});
void test("confirmation requires the stored size, media type, SHA256 and server encryption", async () => {
  for (const key of ["contentType", "checksumSha256", "encryption"] as const) {
    const f = fixture();
    f.state.metadata[key] = "wrong";
    await assert.rejects(f.confirm());
    assert.equal(f.calls.confirmed, 0);
    assert.equal(f.calls.audit, 0);
  }
  const f = fixture();
  f.state.metadata.byteSize++;
  await assert.rejects(f.confirm());
  assert.equal(f.calls.confirmed, 0);
});
void test("expired, foreign-owned and absent documents cannot be confirmed", async () => {
  const f = fixture();
  f.state.expiry = new Date(0);
  await assert.rejects(f.confirm());
  f.state.expiry = new Date("2099-01-01");
  f.state.owner = "other";
  await assert.rejects(f.confirm());
  f.state.owner = "reporter";
  f.state.found = false;
  await assert.rejects(f.confirm());
  assert.equal(f.calls.head, 0);
});
void test("successful confirmation is persisted once and replay does not fetch the object again", async () => {
  const f = fixture();
  assert.deepEqual(await f.confirm(), { documentReference: reference, status: "UPLOADED" });
  assert.deepEqual(await f.confirm(), { documentReference: reference, status: "UPLOADED" });
  assert.equal(f.calls.head, 1);
  assert.equal(f.calls.confirmed, 1);
  assert.equal(f.calls.audit, 1);
});
void test("a lost confirmation claim cannot write confirmation audit", async () => {
  const f = fixture();
  f.state.claim = 0;
  await assert.rejects(f.confirm());
  assert.equal(f.state.documentStatus, "PENDING_UPLOAD");
  assert.equal(f.calls.audit, 0);
});
void test("unconfirmed, foreign or arbitrary references cannot be attached", async () => {
  const f = fixture();
  await assert.rejects(f.attach());
  f.state.documentStatus = "UPLOADED";
  f.state.owner = "other";
  await assert.rejects(f.attach());
  await assert.rejects(
    f.tontines.attachMemberIncidentEvidence(
      "reporter",
      "group-ref",
      "incident-ref",
      "secure_doc_unverified",
    ),
  );
  assert.equal(f.calls.evidence, 0);
});
void test("attachment claims only the verified owned document and preserves replay details", async () => {
  const f = fixture();
  await f.confirm();
  const first = await f.attach("  Acte justificatif  ");
  assert.equal(f.state.documentStatus, "ATTACHED");
  assert.equal(first.description, "Acte justificatif");
  f.state.existing = { ...first, submittedByUserId: "reporter" };
  assert.deepEqual(await f.attach("Acte justificatif"), first);
  await assert.rejects(f.attach("Autre note"));
  assert.equal(f.calls.evidence, 1);
  assert.equal(f.calls.audit, 2);
});
void test("a lost attachment claim never creates a dangling evidence record", async () => {
  const f = fixture();
  f.state.documentStatus = "UPLOADED";
  f.state.claim = 0;
  await assert.rejects(f.attach());
  assert.equal(f.calls.evidence, 0);
  assert.equal(f.calls.audit, 0);
});
