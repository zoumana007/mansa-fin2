import assert from "node:assert/strict";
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
    0,
  );
}
