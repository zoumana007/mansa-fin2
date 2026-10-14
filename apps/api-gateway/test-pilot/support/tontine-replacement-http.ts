import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";

function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
}

/** Seed initial past/future positions only; exits, consent, votes and transfer use HTTP. */
export async function exerciseReplacementHttp(f: Fixture) {
  const { prisma, request, ledger, creator, member } = f;
  const candidate = await f.actor("replacement_candidate");
  await prisma.userProfile.create({
    data: {
      userId: candidate.user.id,
      username: "replacement_candidate",
      mansaIdentifier: "replacement_candidate",
      firstName: "HTTP",
      lastName: "Candidate",
    },
  });
  await prisma.kycProfile.create({
    data: { userId: candidate.user.id, countryCode: "ML", level: "LEVEL_1", status: "APPROVED" },
  });
  const id = randomUUID(),
    past = new Date(Date.now() - 60_000),
    future = new Date(Date.now() + 86_400_000);
  const context = { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" };
  const reference = "tnt_http_replacement",
    root = `/v1/tontines/${reference}`;
  const collection = await prisma.ledgerAccount.create({
    data: {
      publicReference: "http_replacement_collection",
      ownerType: "TECHNICAL",
      ownerId: id,
      subtype: "TONTINE_COLLECTION",
      type: "LIABILITY",
      normalBalance: "CREDIT",
      ...context,
    },
  });
  await prisma.tontine.create({
    data: {
      id,
      publicReference: reference,
      name: "Shared future replacement fixture",
      ...context,
      type: "ROTATING_STANDARD",
      status: "ACTIVE",
      creatorUserId: creator.user.id,
      collectionLedgerAccountId: collection.id,
      contributionAmount: 10000n,
      frequency: "MONTHLY",
      memberTargetCount: 2,
      minMemberCount: 2,
      maxMemberCount: 20,
      termsVersion: "replacement_v1",
      sharePolicy: {
        coOwnedPartsAllowed: true,
        multipleIndividualPartsAllowed: true,
        maxPartsPerMember: 3,
      },
    },
  });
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
  const members = await Promise.all(
    [creator, member].map((actor, index) =>
      prisma.tontineMember.create({
        data: {
          tontineId: id,
          userId: actor.user.id,
          status: "ACTIVE",
          role: index === 0 ? "CREATOR" : "MEMBER",
          termsVersionAccepted: "replacement_v1",
          termsAcceptedAt: past,
          joinedAt: past,
        },
      }),
    ),
  );
  const [a, b] = members;
  assert.ok(a && b);
  const individual = await prisma.tontineParticipationShare.create({
    data: {
      tontineId: id,
      publicReference: "tns_replacement_individual",
      shareNumber: 1,
      payoutMode: "INDIVIDUAL",
      status: "ACTIVE",
      createdByUserId: creator.user.id,
      holders: { create: [{ memberId: a.id, allocationBps: 10000, acceptedAt: past }] },
    },
  });
  const shared = await prisma.tontineParticipationShare.create({
    data: {
      tontineId: id,
      publicReference: "tns_replacement_shared",
      shareNumber: 2,
      payoutMode: "SHARED",
      status: "ACTIVE",
      createdByUserId: creator.user.id,
      holders: {
        create: [
          { memberId: a.id, allocationBps: 7500, acceptedAt: past },
          { memberId: b.id, allocationBps: 2500, acceptedAt: past },
        ],
      },
    },
  });
  const pastRound = await prisma.tontineRound.create({
    data: {
      tontineId: id,
      roundNumber: 1,
      opensAt: past,
      dueAt: past,
      expectedGrossAmount: 20000n,
      beneficiaryParticipationShareId: individual.id,
      beneficiaryAllocationSnapshot: [{ memberId: a.id, allocationBps: 10000 }],
      contributions: {
        create: [
          {
            tontineId: id,
            memberId: a.id,
            publicReference: "tcn_replacement_past_a",
            amountBase: 17500n,
            amountDue: 17500n,
            dueAt: past,
          },
          {
            tontineId: id,
            memberId: b.id,
            publicReference: "tcn_replacement_past_b",
            amountBase: 2500n,
            amountDue: 2500n,
            dueAt: past,
          },
        ],
      },
    },
  });
  const futureRound = await prisma.tontineRound.create({
    data: {
      tontineId: id,
      roundNumber: 2,
      opensAt: future,
      dueAt: new Date(future.getTime() + 86_400_000),
      expectedGrossAmount: 20000n,
      beneficiaryParticipationShareId: shared.id,
      beneficiaryAllocationSnapshot: [
        { memberId: a.id, allocationBps: 7500 },
        { memberId: b.id, allocationBps: 2500 },
      ],
      contributions: {
        create: [
          {
            tontineId: id,
            memberId: a.id,
            publicReference: "tcn_replacement_future_a",
            amountBase: 17500n,
            amountDue: 17500n,
            dueAt: new Date(future.getTime() + 86_400_000),
          },
          {
            tontineId: id,
            memberId: b.id,
            publicReference: "tcn_replacement_future_b",
            amountBase: 2500n,
            amountDue: 2500n,
            dueAt: new Date(future.getTime() + 86_400_000),
          },
        ],
      },
    },
  });
  await ledger.postTransaction(
    {
      journalCode: "GENERAL",
      ...context,
      type: "TEST_FUNDING",
      idempotencyKey: "http-replacement-funding",
      source: "isolated-http",
      description: "Synthetic replacement funds",
      effectiveAt: past.toISOString(),
      entries: [
        { accountId: f.fundingId, direction: "DEBIT", amount: "25000", label: "Synthetic funding" },
        {
          accountId: f.walletA.ledgerAccountId,
          direction: "CREDIT",
          amount: "20000",
          label: "Synthetic wallet",
        },
        {
          accountId: f.walletB.ledgerAccountId,
          direction: "CREDIT",
          amount: "5000",
          label: "Synthetic wallet",
        },
      ],
    },
    creator.user.id,
  );
  for (const [actor, wallet, ref] of [
    [creator, f.walletA, "tcn_replacement_past_a"],
    [member, f.walletB, "tcn_replacement_past_b"],
  ] as const) {
    const path = `/v1/tontines/contributions/${ref}`;
    await request(path + "/initiate", actor.token, 201, {
      sourceWalletId: wallet.id,
      idempotencyKey: `replacement-${ref}`,
    });
    await request(path + "/settle", actor.token, 201, {});
  }
  const historical = await prisma.tontineContribution.findMany({
    where: { roundId: pastRound.id },
    orderBy: { id: "asc" },
  });
  const originalPastRound = await prisma.tontineRound.findUniqueOrThrow({
    where: { id: pastRound.id },
  });
  const futureContributions = await prisma.tontineContribution.findMany({
    where: { roundId: futureRound.id },
    orderBy: { id: "asc" },
  });
  const ledgerBefore = await prisma.ledgerTransaction.findMany({
    orderBy: { id: "asc" },
    include: { entries: { orderBy: { id: "asc" } } },
  });
  const exitPath = root + "/membership/exit-requests";
  const exit = await request(exitPath, member.token, 201, {
    reason: "Transfer only untouched future position",
  });
  const exitRef = field(exit.payload, "publicReference");
  assert.equal(
    (await request(exitPath, member.token, 201, { reason: "Repeated exit request" })).payload
      .publicReference,
    exitRef,
  );
  await request(`${exitPath}/${exitRef}/cancel`, creator.token, 401, {});
  const proposed = await request(
    `${exitPath}/${exitRef}/replacement-proposals`,
    creator.token,
    201,
    {
      candidateHandle: "replacement_candidate",
      expiresAt: new Date(Date.now() + 600_000).toISOString(),
    },
  );
  const decisionRef = field(proposed.payload, "publicReference");
  const path = `${root}/replacement-decisions/${decisionRef}`;
  await request(path + "/execute", creator.token, 409, {});
  await request(`${root}/decisions/${decisionRef}/vote`, creator.token, 201, { choice: "APPROVE" });
  await request(path + "/execute", creator.token, 409, {});
  await request(`${root}/decisions/${decisionRef}/vote`, member.token, 201, { choice: "APPROVE" });
  await request(path + "/terms", f.stranger.token, 401);
  const terms = await request(path + "/terms", candidate.token, 200);
  const hash = field(terms.payload, "commitmentHash");
  assert.equal((await request(path + "/readiness", creator.token, 200)).payload.executable, false);
  await request(path + "/accept", candidate.token, 409, {
    termsVersion: "replacement_v1",
    commitmentHash: "f".repeat(64),
  });
  const acceptance = { termsVersion: "replacement_v1", commitmentHash: hash };
  await request(path + "/accept", candidate.token, 201, acceptance);
  await request(path + "/accept", candidate.token, 201, acceptance);
  assert.equal((await request(path + "/readiness", creator.token, 200)).payload.executable, true);
  await request(path + "/execute", candidate.token, 401, {});
  await prisma.kycProfile.update({
    where: { userId: candidate.user.id },
    data: { status: "SUSPENDED" },
  });
  await request(path + "/execute", creator.token, 409, {});
  assert.equal(
    (await prisma.tontineMember.findUniqueOrThrow({ where: { id: b.id } })).status,
    "ACTIVE",
  );
  await prisma.kycProfile.update({
    where: { userId: candidate.user.id },
    data: { status: "APPROVED" },
  });
  const [executed, concurrent] = await Promise.all([
    request(path + "/execute", creator.token, 201, {}),
    request(path + "/execute", creator.token, 201, {}),
  ]);
  assert.equal(executed.payload.status, "EXECUTED");
  assert.deepEqual(concurrent.payload, executed.payload);
  assert.deepEqual(
    (await request(path + "/execute", creator.token, 201, {})).payload,
    executed.payload,
  );
  const activated = await prisma.tontineMember.findUniqueOrThrow({
    where: { tontineId_userId: { tontineId: id, userId: candidate.user.id } },
  });
  assert.equal(activated.status, "ACTIVE");
  assert.equal(
    (await prisma.tontineMember.findUniqueOrThrow({ where: { id: b.id } })).status,
    "REPLACED",
  );
  assert.equal(
    (await prisma.tontineExitRequest.findUniqueOrThrow({ where: { publicReference: exitRef } }))
      .status,
    "APPROVED",
  );
  assert.deepEqual(
    await prisma.tontineContribution.findMany({
      where: { roundId: pastRound.id },
      orderBy: { id: "asc" },
    }),
    historical,
  );
  assert.deepEqual(
    await prisma.tontineRound.findUniqueOrThrow({ where: { id: pastRound.id } }),
    originalPastRound,
  );
  const moved = await prisma.tontineContribution.findMany({
    where: { roundId: futureRound.id },
    orderBy: { id: "asc" },
  });
  assert.deepEqual(
    moved,
    futureContributions.map((row) =>
      row.memberId === b.id
        ? {
            ...row,
            memberId: activated.id,
            updatedAt: moved.find((item) => item.id === row.id)?.updatedAt,
          }
        : row,
    ),
  );
  const changed = await prisma.tontineRound.findUniqueOrThrow({ where: { id: futureRound.id } });
  assert.deepEqual(changed.beneficiaryAllocationSnapshot, [
    { memberId: a.id, allocationBps: 7500 },
    { memberId: activated.id, allocationBps: 2500 },
  ]);
  assert.equal(changed.expectedGrossAmount, futureRound.expectedGrossAmount);
  assert.equal(changed.dueAt.toISOString(), futureRound.dueAt.toISOString());
  assert.equal(changed.opensAt.toISOString(), futureRound.opensAt.toISOString());
  const holders = await prisma.tontineParticipationShareHolder.findMany({
    where: { shareId: shared.id },
  });
  assert.deepEqual(
    holders.map((holder) => [holder.memberId, holder.allocationBps]).sort(),
    [
      [a.id, 7500],
      [activated.id, 2500],
    ].sort(),
  );
  assert.deepEqual(
    await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    ledgerBefore,
  );
  assert.equal((await ledger.getBalance(collection.id)).balance, "20000");
  assert.equal(
    await prisma.tontineAudit.count({
      where: { tontineId: id, action: "tontine.member.replacement_executed" },
    }),
    1,
  );
  assert.equal(
    await prisma.notification.count({
      where: { type: "tontine.member.replaced", businessReference: decisionRef },
    }),
    3,
  );
  // The earlier shared payout proves actual received turns; no synthetic receivedTurnAt override.
  const dueReference = "tnt_http_shared_due";
  const dueGroup = await prisma.tontine.findUniqueOrThrow({
    where: { publicReference: dueReference },
  });
  const paidRoundBefore = await prisma.tontineRound.findFirstOrThrow({
    where: { tontineId: dueGroup.id },
  });
  const holdersBefore = await prisma.tontineParticipationShareHolder.findMany({
    where: { share: { tontineId: dueGroup.id } },
    orderBy: { id: "asc" },
  });
  const secondCandidate = await f.actor("creator_replacement_candidate");
  await prisma.userProfile.create({
    data: {
      userId: secondCandidate.user.id,
      username: "creator_replacement_candidate",
      mansaIdentifier: "creator_replacement_candidate",
      firstName: "HTTP",
      lastName: "Candidate",
    },
  });
  await prisma.kycProfile.create({
    data: {
      userId: secondCandidate.user.id,
      countryCode: "ML",
      level: "LEVEL_1",
      status: "APPROVED",
    },
  });
  for (const [exiting, incoming, handle] of [
    [member, candidate, "replacement_candidate"],
    [creator, secondCandidate, "creator_replacement_candidate"],
  ] as const) {
    const dueRoot = `/v1/tontines/${dueReference}`;
    const sourceMember = await prisma.tontineMember.findUniqueOrThrow({
      where: { tontineId_userId: { tontineId: dueGroup.id, userId: exiting.user.id } },
    });
    assert.ok(sourceMember.receivedTurnAt);
    const requestExit = await request(dueRoot + "/membership/exit-requests", exiting.token, 201, {
      reason: "Review required after a received turn",
    });
    const requestRef = field(requestExit.payload, "publicReference");
    const decision = await request(
      `${dueRoot}/membership/exit-requests/${requestRef}/replacement-proposals`,
      creator.token,
      201,
      {
        candidateHandle: handle,
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
      },
    );
    const decisionReference = field(decision.payload, "publicReference");
    for (const voter of [creator, member])
      await request(`${dueRoot}/decisions/${decisionReference}/vote`, voter.token, 201, {
        choice: "APPROVE",
      });
    const dossier = `${dueRoot}/replacement-decisions/${decisionReference}`;
    const termsRead = await request(dossier + "/terms", incoming.token, 200);
    await request(dossier + "/accept", incoming.token, 201, {
      termsVersion: "shared_due_v1",
      commitmentHash: field(termsRead.payload, "commitmentHash"),
    });
    const reviewRequired = await request(dossier + "/execute", creator.token, 201, {});
    assert.equal(reviewRequired.payload.status, "REQUIRES_MANUAL_REVIEW");
    assert.deepEqual(
      (await request(dossier + "/execute", creator.token, 201, {})).payload,
      reviewRequired.payload,
    );
    assert.equal(
      await prisma.tontineDispute.count({
        where: { tontineId: dueGroup.id, subjectReference: decisionReference },
      }),
      1,
    );
    assert.equal(
      (await prisma.tontineMember.findUniqueOrThrow({ where: { id: sourceMember.id } })).status,
      "ACTIVE",
    );
    assert.equal(
      (
        await prisma.tontineExitRequest.findUniqueOrThrow({
          where: { publicReference: requestRef },
        })
      ).status,
      "PENDING",
    );
  }
  assert.deepEqual(
    await prisma.tontineRound.findUniqueOrThrow({ where: { id: paidRoundBefore.id } }),
    paidRoundBefore,
  );
  assert.deepEqual(
    await prisma.tontineParticipationShareHolder.findMany({
      where: { share: { tontineId: dueGroup.id } },
      orderBy: { id: "asc" },
    }),
    holdersBefore,
  );
  assert.deepEqual(
    await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    ledgerBefore,
  );
}
