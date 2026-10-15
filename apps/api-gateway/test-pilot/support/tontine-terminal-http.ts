import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
}

/** Exercise real guards and service ABAC without changing a financial fixture. */
async function terminalAccessMatrix(f: Fixture, root: string) {
  const permissions = ["tontine.cancellation.execute", "tontine.archive.execute"];
  const cancelOnly = await f.actor("terminal_cancel_only", ["tontine.cancellation.execute"]);
  const archiveOnly = await f.actor("terminal_archive_only", ["tontine.archive.execute"]);
  const restricted = await f.actor("terminal_restricted", permissions);
  const context = { countryCode: "ML", environment: "SANDBOX" };
  const query = "?countryCode=ML&environment=SANDBOX";
  for (const [kind, wrongActor] of [
    ["cancellation", archiveOnly],
    ["archive", cancelOnly],
  ] as const) {
    const path = `${root}/${kind}`;
    for (const token of [null, wrongActor.token, f.stranger.token]) {
      const status = token === null ? 401 : 403;
      await f.request(path + query, token, status);
      await f.request(path, token, status, { ...context, note: "Must not mutate" });
    }
  }
  const baseline = await f.prisma.roleAssignment.findUniqueOrThrow({
    where: { id: restricted.assignment.id },
  });
  const now = Date.now();
  const restrictions = [
    { data: { revokedAt: new Date(now - 1_000) }, expected: 403 },
    { data: { expiresAt: new Date(now - 1_000) }, expected: 403 },
    { data: { validFrom: new Date(now + 86_400_000) }, expected: 403 },
    { data: { scopeType: "SELF" as const, scopeId: restricted.user.id }, expected: 403 },
    { data: { countryCode: "FR" }, expected: 401 },
    { data: { environment: "PRODUCTION" }, expected: 401 },
  ];
  for (const restriction of restrictions) {
    await f.prisma.roleAssignment.update({
      where: { id: restricted.assignment.id },
      data: {
        revokedAt: baseline.revokedAt,
        expiresAt: baseline.expiresAt,
        validFrom: baseline.validFrom,
        scopeType: baseline.scopeType,
        scopeId: baseline.scopeId,
        countryCode: baseline.countryCode,
        environment: baseline.environment,
        ...restriction.data,
      },
    });
    for (const kind of ["cancellation", "archive"]) {
      await f.request(`${root}/${kind}` + query, restricted.token, restriction.expected);
      await f.request(`${root}/${kind}`, restricted.token, restriction.expected, {
        ...context,
        note: "Restricted assignment cannot finalize",
      });
    }
  }
  await f.prisma.roleAssignment.update({
    where: { id: restricted.assignment.id },
    data: { environment: baseline.environment },
  });
  const denied = async (expected: number) => {
    for (const kind of ["cancellation", "archive"]) {
      await f.request(`${root}/${kind}` + query, restricted.token, expected);
      await f.request(`${root}/${kind}`, restricted.token, expected, {
        ...context,
        note: "Disabled identity cannot finalize",
      });
    }
  };
  await f.request(`${root}/cancellation` + query, restricted.token, 200);
  await f.prisma.role.update({ where: { id: baseline.roleId }, data: { status: "ARCHIVED" } });
  await denied(403);
  await f.prisma.role.update({ where: { id: baseline.roleId }, data: { status: "ACTIVE" } });
  await f.prisma.user.update({ where: { id: restricted.user.id }, data: { status: "SUSPENDED" } });
  await denied(401);
  await f.prisma.user.update({ where: { id: restricted.user.id }, data: { status: "ACTIVE" } });
  await f.prisma.userSession.updateMany({
    where: { userId: restricted.user.id },
    data: { status: "REVOKED", revokedAt: new Date() },
  });
  await denied(401);
}

/** Initial group is seeded; cotisations, unanimous vote, refunds and terminal actions are HTTP. */
export async function exerciseTerminalHttp(f: Fixture) {
  const { prisma, request, creator, member } = f;
  const operator = await f.actor("terminal_operator", [
    "tontine.cancellation.execute",
    "tontine.archive.execute",
  ]);
  const password = await f.actor(
    "terminal_password",
    ["tontine.cancellation.execute", "tontine.archive.execute"],
    false,
  );
  const checker = await f.actor("terminal_checker", ["tontine.compliance.review"]);
  const executor = await f.actor("terminal_refund", ["tontine.refund.execute"]);
  const context = { countryCode: "ML", environment: "SANDBOX" };
  const query = "?countryCode=ML&environment=SANDBOX";
  const id = randomUUID(),
    reference = "tnt_http_cancelled",
    root = `/v1/tontines/${reference}`;
  const past = new Date(Date.now() - 60_000),
    expiresAt = new Date(Date.now() + 600_000).toISOString();
  const collection = await prisma.ledgerAccount.create({
    data: {
      publicReference: "http_cancel_collection",
      ownerType: "TECHNICAL",
      ownerId: id,
      type: "LIABILITY",
      subtype: "TONTINE_COLLECTION",
      normalBalance: "CREDIT",
      currencyCode: "XOF",
      ...context,
    },
  });
  await prisma.tontine.create({
    data: {
      id,
      publicReference: reference,
      name: "Cancellation fixture",
      ...context,
      currencyCode: "XOF",
      type: "ROTATING_STANDARD",
      status: "ACTIVE",
      creatorUserId: creator.user.id,
      collectionLedgerAccountId: collection.id,
      contributionAmount: 10000n,
      frequency: "MONTHLY",
      memberTargetCount: 2,
      minMemberCount: 2,
      maxMemberCount: 20,
      termsVersion: "cancel_v1",
    },
  });
  const members = await Promise.all(
    [creator, member].map((actor, index) =>
      prisma.tontineMember.create({
        data: {
          tontineId: id,
          userId: actor.user.id,
          status: "ACTIVE",
          role: index === 0 ? "CREATOR" : "MEMBER",
          rotationPosition: index + 1,
          termsVersionAccepted: "cancel_v1",
          termsAcceptedAt: past,
        },
      }),
    ),
  );
  assert.ok(members[0] && members[1]);
  await prisma.tontineRuleVersion.create({
    data: {
      tontineId: id,
      version: 1,
      effectiveAt: past,
      contributionAmount: 10000n,
      frequencyRule: { frequency: "MONTHLY" },
      termsHash: "a".repeat(64),
      createdByUserId: creator.user.id,
      payoutPolicyRef: f.pricingId,
    },
  });
  await prisma.tontineRound.create({
    data: {
      tontineId: id,
      roundNumber: 1,
      beneficiaryMemberId: members[0].id,
      opensAt: past,
      dueAt: past,
      expectedGrossAmount: 20000n,
      contributions: {
        create: members.map((item, index) => ({
          tontineId: id,
          memberId: item.id,
          publicReference: `tnc_cancel_${String(index)}`,
          amountBase: 10000n,
          amountDue: 10000n,
          dueAt: past,
        })),
      },
    },
  });
  await prisma.tontineRound.create({
    data: {
      tontineId: id,
      roundNumber: 2,
      beneficiaryMemberId: members[1].id,
      opensAt: new Date(Date.now() + 86_400_000),
      dueAt: new Date(Date.now() + 172_800_000),
      expectedGrossAmount: 20000n,
    },
  });
  for (const [index, actor, wallet] of [
    [0, creator, f.walletA],
    [1, member, f.walletB],
  ] as const) {
    const path = `/v1/tontines/contributions/tnc_cancel_${String(index)}`;
    await request(path + "/initiate", actor.token, 201, {
      sourceWalletId: wallet.id,
      idempotencyKey: `cancel-http-${String(index)}`,
    });
    await request(path + "/settle", actor.token, 201, {});
  }
  await request(root + "/archive", operator.token, 409, {
    ...context,
    note: "Active group cannot be archived",
  });
  await request(root + "/cancellation", operator.token, 409, {
    ...context,
    note: "No unanimous cancellation yet",
  });
  const proposal = await request(root + "/lifecycle-proposals", creator.token, 201, {
    action: "CANCEL",
    expiresAt,
  });
  const decision = field(proposal.payload, "publicReference");
  for (const actor of [creator, member])
    await request(`${root}/decisions/${decision}/vote`, actor.token, 201, { choice: "APPROVE" });
  assert.equal(
    (await prisma.tontine.findUniqueOrThrow({ where: { id } })).status,
    "CANCEL_PENDING",
  );
  await request(root + "/cancellation", operator.token, 409, {
    ...context,
    note: "Confirmed principal has not been returned",
  });
  const refundReferences: string[] = [];
  for (const index of [0, 1]) {
    const created = await request(
      `${root}/contributions/tnc_cancel_${String(index)}/refund-instructions`,
      f.compliance.token,
      201,
      {
        ...context,
        amount: "10000",
        idempotencyKey: `cancel-refund-${String(index)}`,
        note: "Return complete original principal",
      },
    );
    const refundReference = field(created.payload, "publicReference");
    refundReferences.push(refundReference);
    const refund = `${root}/refund-instructions/${refundReference}`;
    const review = {
      ...context,
      choice: "APPROVE",
      note: "Independent cancellation refund review",
    };
    await request(refund + "/compliance-review", checker.token, 201, review);
    await request(refund + "/fraud-review", f.fraud.token, 201, review);
    const consent = await request(refund + "/consent", creator.token, 201, {
      ...context,
      expiresAt,
    });
    for (const actor of [creator, member])
      await request(
        `${root}/refund-consents/${field(consent.payload, "publicReference")}/votes`,
        actor.token,
        201,
        { ...context, choice: "APPROVE" },
      );
    const preview = await request(refund + "/settlement-preview" + query, executor.token, 200);
    await request(refund + "/settlement", executor.token, 201, {
      ...context,
      expectedSnapshotHash: field(preview.payload, "snapshotHash"),
      note: "Execute verified cancellation refund",
    });
    if (index === 0)
      await request(root + "/cancellation", operator.token, 409, {
        ...context,
        note: "One member is still awaiting refund",
      });
  }
  const before = await prisma.ledgerTransaction.findMany({
    orderBy: { id: "asc" },
    include: { entries: { orderBy: { id: "asc" } } },
  });
  const history = await prisma.tontineContribution.findMany({
    where: { tontineId: id },
    orderBy: { id: "asc" },
  });
  const rounds = await prisma.tontineRound.findMany({
    where: { tontineId: id },
    orderBy: { id: "asc" },
  });
  const audits = await prisma.tontineAudit.findMany({
    where: { tontineId: id },
    orderBy: { id: "asc" },
  });
  const notifications = await prisma.notification.findMany({
    where: { businessReference: reference },
    orderBy: { id: "asc" },
  });
  await terminalAccessMatrix(f, root);
  assert.deepEqual(
    await prisma.tontineAudit.findMany({ where: { tontineId: id }, orderBy: { id: "asc" } }),
    audits,
  );
  assert.equal(
    (await prisma.tontine.findUniqueOrThrow({ where: { id } })).status,
    "CANCEL_PENDING",
  );
  assert.deepEqual(
    await prisma.notification.findMany({
      where: { businessReference: reference },
      orderBy: { id: "asc" },
    }),
    notifications,
  );
  for (const kind of ["cancellation", "archive"]) {
    await request(`${root}/${kind}` + query, creator.token, 403);
    await request(`${root}/${kind}` + query, password.token, 403);
    await request(`${root}/${kind}`, password.token, 403, {
      ...context,
      note: "Password assurance is insufficient",
    });
    await request(`${root}/${kind}?countryCode=FR&environment=SANDBOX`, operator.token, 401);
    await request(`${root}/${kind}?countryCode=ML&environment=PRODUCTION`, operator.token, 401);
    await request(`/v1/tontines/tnt_not_found/${kind}` + query, operator.token, 401);
    for (const body of [
      { ...context, note: " " },
      { ...context, note: "x".repeat(501) },
      { ...context, note: "Valid reason", amount: "1" },
      { ...context, note: "Valid reason", mode: "AUTOMATIC" },
    ])
      await request(`${root}/${kind}`, operator.token, 400, body);
    assert.deepEqual(
      (await request(`${root}/${kind}` + query, operator.token, 200)).payload.blockers,
      [],
    );
    const results = await Promise.all(
      [1, 2].map(() =>
        request(`${root}/${kind}`, operator.token, 201, {
          ...context,
          note: "Verified terminal operation",
        }),
      ),
    );
    assert.deepEqual(results[0]?.payload, results[1]?.payload);
    assert.equal(results[0]?.payload.status, kind === "archive" ? "ARCHIVED" : "CANCELLED");
    assert.equal(
      await prisma.tontineAudit.count({
        where: {
          tontineId: id,
          action: kind === "archive" ? "tontine.archived" : "tontine.cancelled",
        },
      }),
      1,
    );
  }
  assert.deepEqual(
    await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    before,
  );
  assert.deepEqual(
    await prisma.tontineContribution.findMany({ where: { tontineId: id }, orderBy: { id: "asc" } }),
    history,
  );
  assert.deepEqual(
    await prisma.tontineRound.findMany({ where: { tontineId: id }, orderBy: { id: "asc" } }),
    rounds,
  );
  await request(`/v1/tontines/tnt_http_shared_due/cancellation`, operator.token, 409, {
    ...context,
    note: "A paid turn forbids this cancellation",
  });
  await request(`/v1/tontines/tnt_http_completed_manual/archive`, operator.token, 201, {
    ...context,
    note: "Archive a verified completed shared cycle",
  });
  const receipt = await request(
    `/v1/tontines/tnt_http_completed_manual/rounds/1/payout-receipt`,
    creator.token,
    200,
  );
  assert.equal(receipt.response.headers.get("cache-control"), "private, no-store");
  await request(
    `/v1/tontines/tnt_http_completed_manual/rounds/1/payout-receipt`,
    f.stranger.token,
    409,
  );
  for (const [index, refundReference] of refundReferences.entries()) {
    const owner = index === 0 ? creator : member;
    const other = index === 0 ? member : creator;
    const path = `${root}/refund-instructions/${refundReference}/receipt`;
    const document = await request(path, owner.token, 200);
    assert.equal(document.response.headers.get("cache-control"), "private, no-store");
    await request(path, other.token, 401);
    await request(path, f.stranger.token, 401);
    const pdf = await fetch(f.base + path + "/pdf", {
      headers: { Authorization: `Bearer ${owner.token}` },
    });
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("cache-control"), "private, no-store");
    assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.equal(
      Buffer.from(await pdf.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      "%PDF-",
    );
    await request(path + "/pdf", other.token, 401);
    await request(path + "/pdf", f.stranger.token, 401);
  }
  for (const [index, actor] of [creator, member].entries()) {
    const path = `/v1/tontines/contributions/tnc_cancel_${String(index)}/receipt`;
    const results = await Promise.all([
      request(path, actor.token, 200),
      request(path, actor.token, 200),
    ]);
    assert.deepEqual(results[0].payload, results[1].payload);
    assert.equal(results[0].payload.status, "AVAILABLE");
    assert.equal(results[0].response.headers.get("cache-control"), "private, no-store");
    await request(path, index === 0 ? member.token : creator.token, 401);
    await request(path, f.stranger.token, 401);
    await request(path, null, 401);
    await request(path + "/pdf", f.stranger.token, 401);
    const pdf = await fetch(f.base + path + "/pdf", {
      headers: { Authorization: `Bearer ${actor.token}` },
    });
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("content-type"), "application/pdf");
    assert.equal(pdf.headers.get("cache-control"), "private, no-store");
    assert.equal(
      Buffer.from(await pdf.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      "%PDF-",
    );
  }
  assert.deepEqual(
    await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    before,
  );
}
