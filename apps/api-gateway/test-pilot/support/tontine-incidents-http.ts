import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";

/** Real HTTP review; no fabricated document or succession payment. */
export async function exerciseIncidentsHttp(f: Fixture) {
  const { prisma, request, creator, member, compliance, stranger } = f;
  const reference = "tnt_http_shared_due";
  const root = `/v1/tontines/${reference}`;
  const group = await prisma.tontine.findUniqueOrThrow({ where: { publicReference: reference } });
  const beforeMembers = await prisma.tontineMember.findMany({
    where: { tontineId: group.id },
    orderBy: { id: "asc" },
  });
  const beforeRounds = await prisma.tontineRound.findMany({
    where: { tontineId: group.id },
    orderBy: { id: "asc" },
  });
  const balance = await f.ledger.getBalance(f.walletA.ledgerAccountId);
  const password = await f.actor("incident_password", ["tontine.compliance.review"], false);
  for (const type of ["DEATH", "INCAPACITY"] as const) {
    const report = `${root}/members/cycle_member/incidents`;
    await request(report, stranger.token, 401, { type, reason: "Private incident fixture" });
    const created = await request(report, creator.token, 201, {
      type,
      reason: "Private incident fixture",
    });
    const incident = created.payload.publicReference;
    assert.equal(typeof incident, "string");
    const path = `${root}/member-incidents/${String(incident)}`;
    await request(path + "/review", member.token, 403);
    await request(path + "/review", password.token, 403);
    const detail = await request(path + "/review", compliance.token, 200);
    assert.equal(detail.payload.status, "REPORTED");
    assert.equal(detail.response.headers.get("cache-control"), "private, no-store");
    await request(path + "/review", compliance.token, 409, {
      action: "APPROVE",
      note: "No review yet",
    });
    await request(path + "/review", compliance.token, 201, { action: "REQUEST_EVIDENCE" });
    await request(path + "/review", compliance.token, 201, { action: "BEGIN_REVIEW" });
    await request(path + "/review", compliance.token, 409, {
      action: "APPROVE",
      note: "No verified evidence",
    });
    await request(path + "/evidence", creator.token, 401, {
      secureDocumentReference: "tnid_" + "a".repeat(32),
      description: "Unregistered evidence",
    });
    assert.equal(
      (await request(path + "/review", compliance.token, 200)).payload.status,
      "UNDER_REVIEW",
    );
    await request(path + "/review", compliance.token, 400, { action: "REJECT" });
    await request(path + "/review", compliance.token, 201, {
      action: "REJECT",
      note: "Evidence not supplied; no succession decision",
    });
    await request(path + "/review", compliance.token, 201, { action: "CLOSE" });
    await request(path + "/review", compliance.token, 409, { action: "BEGIN_REVIEW" });
    assert.equal((await request(path + "/review", compliance.token, 200)).payload.status, "CLOSED");
    const verified = await request(report, creator.token, 201, {
      type,
      reason: "Document transport qualification only",
    });
    const verifiedPath = `${root}/member-incidents/${String(verified.payload.publicReference)}`;
    const bytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
      "base64",
    );
    const input = {
      contentType: "image/png",
      byteSize: bytes.length,
      contentHash: createHash("sha256").update(bytes).digest("hex"),
    };
    await request(verifiedPath + "/documents/upload", stranger.token, 401, input);
    const upload = await request(verifiedPath + "/documents/upload", creator.token, 201, input);
    assert.equal(typeof upload.payload.uploadUrl, "string");
    const document = String(upload.payload.documentReference);
    const confirmation = `${verifiedPath}/documents/${document}/confirm`;
    const stored = await fetch(String(upload.payload.uploadUrl), {
      method: "PUT",
      headers: upload.payload.headers as Record<string, string>,
      body: bytes,
    });
    assert.equal(stored.status, 200);
    await request(confirmation, member.token, 404, {});
    assert.equal((await request(confirmation, creator.token, 201, {})).payload.status, "UPLOADED");
    assert.equal((await request(confirmation, creator.token, 201, {})).payload.status, "UPLOADED");
    const evidence = await request(verifiedPath + "/evidence", creator.token, 201, {
      secureDocumentReference: document,
      description: "Synthetic PNG, not a legal document",
    });
    await request(verifiedPath + "/review", compliance.token, 201, { action: "BEGIN_REVIEW" });
    const approval = await request(verifiedPath + "/review", compliance.token, 201, {
      action: "APPROVE",
      note: "Test only; no succession payment authorized",
    });
    assert.equal(approval.payload.status, "APPROVED");
    const nextAction = approval.payload.nextAction as Record<string, unknown>;
    assert.equal(nextAction.automaticPayment, false);
    assert.equal(nextAction.execution, "REQUIRES_SEPARATE_SUCCESSION_OR_REPLACEMENT_WORKFLOW");
    const download = `${verifiedPath}/evidence/${String(evidence.payload.publicReference)}/download`;
    await request(download, stranger.token, 401);
    const result = await fetch(f.base + download, {
      headers: { authorization: `Bearer ${member.token}` },
    });
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.equal(result.headers.get("x-content-type-options"), "nosniff");
    assert.deepEqual(Buffer.from(await result.arrayBuffer()), bytes);
    await request(verifiedPath + "/review", compliance.token, 201, { action: "CLOSE" });
    await request(verifiedPath + "/documents/upload", creator.token, 409, input);
  }
  assert.deepEqual(
    await prisma.tontineMember.findMany({
      where: { tontineId: group.id },
      orderBy: { id: "asc" },
    }),
    beforeMembers,
  );
  assert.deepEqual(
    await prisma.tontineRound.findMany({
      where: { tontineId: group.id },
      orderBy: { id: "asc" },
    }),
    beforeRounds,
  );
  assert.deepEqual(await f.ledger.getBalance(f.walletA.ledgerAccountId), balance);
  assert.equal(
    await prisma.tontineMemberIncidentEvidence.count({
      where: { incident: { tontineId: group.id } },
    }),
    2,
  );
}
