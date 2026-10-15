import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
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
    const refund = `${root}/refund-instructions/${field(created.payload, "publicReference")}`;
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
  for (const kind of ["cancellation", "archive"]) {
    await request(`${root}/${kind}` + query, creator.token, 403);
    await request(`${root}/${kind}` + query, password.token, 403);
    await request(`${root}/${kind}?countryCode=FR&environment=SANDBOX`, operator.token, 401);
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
}
