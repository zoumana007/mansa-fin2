import assert from "node:assert/strict";
import type { Fixture } from "./tontine-reduced-http.js";

/** Real HTTP decisions and PostgreSQL arbitration, not financial compensation. */
export async function exerciseDisputesHttp(f: Fixture) {
  const { prisma, request, member, creator, stranger } = f;
  const operator = await f.actor("dispute_operator", ["tontine.admin.resolve_dispute"]);
  const password = await f.actor("dispute_password", ["tontine.admin.resolve_dispute"], false);
  const root = "/v1/tontines/tnt_http_shared_due";
  const group = await prisma.tontine.findUniqueOrThrow({
    where: { publicReference: "tnt_http_shared_due" },
  });
  const ledgerBefore = await prisma.ledgerTransaction.findMany({
    orderBy: { id: "asc" },
    include: { entries: { orderBy: { id: "asc" } } },
  });
  const roundsBefore = await prisma.tontineRound.findMany({
    where: { tontineId: group.id },
    orderBy: { id: "asc" },
  });
  for (const appeal of [false, true]) {
    const input = {
      type: "AMOUNT_ERROR",
      reason: "Private disputed amount fixture",
      subjectReference: "http-review-only",
    };
    await request(root + "/disputes", stranger.token, 401, input);
    const opened = await request(root + "/disputes", member.token, 201, input);
    const reference = opened.payload.publicReference;
    assert.equal(typeof reference, "string");
    const path = `${root}/disputes/${String(reference)}/review`;
    await request(path, creator.token, 403);
    await request(path, password.token, 403);
    await request(
      `/v1/tontines/tnt_http_replacement/disputes/${String(reference)}/review`,
      operator.token,
      401,
    );
    const detail = await request(path, operator.token, 200);
    assert.equal(detail.payload.status, "OPEN");
    assert.equal(detail.response.headers.get("cache-control"), "private, no-store");
    await request(path, operator.token, 409, { action: "FINALIZE", note: "Premature closure" });
    await request(path, operator.token, 201, { action: "TRIAGE" });
    await request(path, operator.token, 201, { action: "REQUEST_EVIDENCE" });
    await request(path, operator.token, 201, { action: "BEGIN_REVIEW" });
    await request(path, operator.token, 400, { action: "RESOLVE" });
    const resolution = {
      action: "RESOLVE",
      note: "Internal-only resolution fixture; no financial adjustment",
    };
    const results = await Promise.all(
      [1, 2].map(async () => {
        const response = await fetch(f.base + path, {
          method: "POST",
          headers: {
            authorization: `Bearer ${operator.token}`,
            "content-type": "application/json",
          },
          body: JSON.stringify(resolution),
        });
        await response.arrayBuffer();
        return response.status;
      }),
    );
    assert.deepEqual(results.sort(), [201, 409]);
    const resolved = await request(path, operator.token, 200);
    assert.equal(resolved.payload.status, "RESOLVED");
    assert.equal(typeof resolved.payload.resolvedAt, "string");
    if (appeal) await request(path, operator.token, 201, { action: "ALLOW_APPEAL" });
    await request(path, operator.token, 400, { action: "FINALIZE" });
    await request(path, operator.token, 201, {
      action: "FINALIZE",
      note: "Final review only; no Ledger operation",
    });
    await request(path, operator.token, 409, {
      action: "FINALIZE",
      note: "No duplicate finalization",
    });
    const final = await request(path, operator.token, 200);
    assert.equal(final.payload.status, "FINAL");
    assert.equal(final.payload.resolvedAt, resolved.payload.resolvedAt);
    const queue = `/v1/tontines/review/disputes?environment=SANDBOX&countryCode=ML&status=FINAL&search=${String(reference)}`;
    await request(queue, member.token, 403);
    await request(queue, password.token, 403);
    const listed = await request(queue, operator.token, 200);
    assert.ok(Array.isArray(listed.payload.items));
    assert.equal(listed.payload.items.length, 1);
    assert.equal(JSON.stringify(listed.payload).includes(input.reason), false);
    assert.equal(JSON.stringify(listed.payload).includes(member.user.id), false);
    const foreign = await request(
      queue.replace("countryCode=ML", "countryCode=FR"),
      operator.token,
      200,
    );
    assert.deepEqual(foreign.payload.items, []);
    await request(
      queue.replace("countryCode=ML", "countryCode=FR") + `&cursor=${String(reference)}`,
      operator.token,
      400,
    );
    const audits = await prisma.tontineAudit.findMany({
      where: {
        tontineId: group.id,
        action: "tontine.dispute.resolve",
        details: { path: ["disputeReference"], equals: reference as string },
      },
    });
    assert.equal(audits.length, 1);
    const notices = await prisma.notification.findMany({
      where: {
        businessReference: reference as string,
        type: "tontine.dispute.resolve",
      },
    });
    assert.equal(notices.length, 1);
    const notice = notices[0];
    assert.ok(notice);
    assert.equal(notice.recipientUserId, member.user.id);
    assert.equal(notice.sensitivity, "PRIVATE");
    assert.equal(JSON.stringify(notices).includes(resolution.note), false);
  }
  assert.deepEqual(
    await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    ledgerBefore,
  );
  assert.deepEqual(
    await prisma.tontineRound.findMany({ where: { tontineId: group.id }, orderBy: { id: "asc" } }),
    roundsBefore,
  );
}
