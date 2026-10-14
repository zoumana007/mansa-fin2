import assert from "node:assert/strict";
import type { Fixture } from "./tontine-reduced-http.js";

function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
}

/** Creation, memberships, shares, votes, activation and contributions all use HTTP. */
export async function exerciseSharedCycleHttp(f: Fixture) {
  const { prisma, request, creator, member, ledger } = f;
  for (const [actor, handle] of [
    [creator, "cycle_creator"],
    [member, "cycle_member"],
  ] as const)
    await prisma.userProfile.create({
      data: {
        userId: actor.user.id,
        mansaIdentifier: handle,
        username: handle,
        firstName: "HTTP",
        lastName: "Fixture",
      },
    });
  const context = { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" };
  const expiresAt = new Date(Date.now() + 600_000).toISOString();
  const input = {
    idempotencyKey: "http_shared_cycle_creation",
    name: "HTTP shared cycle",
    type: "ROTATING_STANDARD",
    ...context,
    contributionAmount: "10000",
    frequency: "DAILY",
    memberTargetCount: 2,
    minMemberCount: 2,
    maxMemberCount: 20,
    startDate: new Date(Date.now() + 3_600_000).toISOString(),
    contributionDueTime: "23:59",
    gracePeriodMinutes: 30,
    rotationMethod: "MEMBER_VOTE_BEFORE_START",
    termsVersion: "cycle_v1",
    sharePolicy: {
      coOwnedPartsAllowed: true,
      multipleIndividualPartsAllowed: true,
      maxPartsPerMember: 3,
    },
  };
  const created = await request("/v1/tontines", creator.token, 201, input);
  const reference = field(created.payload, "publicReference");
  const root = `/v1/tontines/${reference}`;
  assert.equal(
    (await request("/v1/tontines", creator.token, 201, input)).payload.publicReference,
    reference,
  );
  await request("/v1/tontines", creator.token, 409, { ...input, name: "Changed creation" });
  await request(root, f.stranger.token, 401);
  await request(root + "/start", creator.token, 409, {});
  await request(root + "/membership/refresh-kyc", creator.token, 409, {});
  await request(root + "/refund-mode", f.compliance.token, 201, {
    countryCode: "ML",
    environment: "SANDBOX",
    mode: "AUTOMATIC",
    enableAutomaticExecution: true,
    note: "Explicit isolated automatic refund opt-in before terms",
  });
  await request(root + "/payout-pricing", f.compliance.token, 201, {
    pricingRuleId: f.pricingId,
    note: "Configure shared cycle payout policy",
  });
  const invitation = await request(root + "/invitations", creator.token, 201, {
    recipientHandle: "cycle_member",
    expiresAt,
  });
  const inviteReference = field(invitation.payload, "publicReference");
  await request(`/v1/tontines/invitations/${inviteReference}/accept`, f.stranger.token, 401, {});
  await request(`/v1/tontines/invitations/${inviteReference}/accept`, member.token, 201, {});
  for (const actor of [creator, member]) {
    await request(root + "/membership/accept-terms", actor.token, 201, {
      termsVersion: "cycle_v1",
    });
    assert.equal(
      (await request(root + "/membership/refresh-kyc", actor.token, 201, {})).payload.status,
      "ACTIVE",
    );
  }
  const sharedInput = {
    idempotencyKey: "cycle_shared_part",
    payoutMode: "SHARED",
    holderHandles: ["cycle_creator", "cycle_member"],
    allocationBps: [7500, 2500],
  };
  await request(root + "/participation-shares", creator.token, 400, {
    ...sharedInput,
    allocationBps: [7500, 2400],
  });
  const shared = await request(root + "/participation-shares", creator.token, 201, sharedInput);
  const sharedReference = field(shared.payload, "publicReference");
  assert.equal(
    (await request(root + "/participation-shares", creator.token, 201, sharedInput)).payload
      .publicReference,
    sharedReference,
  );
  await request(root + "/participation-shares", creator.token, 409, {
    ...sharedInput,
    allocationBps: [5000, 5000],
  });
  await request(`${root}/participation-shares/${sharedReference}/accept`, creator.token, 201, {});
  await request(root + "/start", creator.token, 409, {});
  assert.equal(
    (await request(`${root}/participation-shares/${sharedReference}/accept`, member.token, 201, {}))
      .payload.status,
    "ACTIVE",
  );
  const individualReferences: string[] = [];
  for (let i = 1; i <= 2; i++) {
    const part = await request(root + "/participation-shares", creator.token, 201, {
      idempotencyKey: `cycle_individual_${String(i)}`,
      payoutMode: "INDIVIDUAL",
      holderHandles: ["cycle_creator"],
      allocationBps: [10000],
    });
    const ref = field(part.payload, "publicReference");
    individualReferences.push(ref);
    await request(`${root}/participation-shares/${ref}/accept`, creator.token, 201, {});
  }
  const order = [sharedReference, ...individualReferences];
  await request(root + "/start", creator.token, 409, {});
  const proposed = await request(root + "/initial-share-rotation-proposals", creator.token, 201, {
    shareReferences: order,
    expiresAt,
  });
  const decisionReference = field(proposed.payload, "publicReference");
  await request(`${root}/decisions/${decisionReference}/vote`, creator.token, 201, {
    choice: "APPROVE",
  });
  await request(root + "/start", creator.token, 409, {});
  await request(`${root}/decisions/${decisionReference}/vote`, member.token, 201, {
    choice: "APPROVE",
  });
  assert.equal((await request(root + "/start", creator.token, 201, {})).payload.status, "ACTIVE");
  await request(root + "/start", creator.token, 409, {});
  const group = await prisma.tontine.findUniqueOrThrow({ where: { publicReference: reference } });
  assert.ok(group.collectionLedgerAccountId);
  const rounds = await prisma.tontineRound.findMany({
    where: { tontineId: group.id },
    orderBy: { roundNumber: "asc" },
    include: { beneficiaryParticipationShare: true, contributions: { include: { member: true } } },
  });
  assert.equal(rounds.length, 3);
  assert.deepEqual(
    rounds.map((round) => round.beneficiaryParticipationShare?.publicReference),
    order,
  );
  const members = await prisma.tontineMember.findMany({ where: { tontineId: group.id } });
  const creatorMembership = members.find((row) => row.userId === creator.user.id);
  const memberMembership = members.find((row) => row.userId === member.user.id);
  assert.ok(creatorMembership && memberMembership);
  for (const round of rounds) {
    assert.equal(round.expectedGrossAmount, 30000n);
    assert.equal(round.confirmedGrossAmount, 0n);
    assert.equal(round.beneficiaryMemberId, null);
    assert.equal(round.contributions.length, 2);
    assert.equal(
      round.contributions.find((c) => c.member.userId === creator.user.id)?.amountBase,
      27500n,
    );
    assert.equal(
      round.contributions.find((c) => c.member.userId === member.user.id)?.amountBase,
      2500n,
    );
    assert.equal(round.graceEndsAt?.getTime(), round.dueAt.getTime() + 1_800_000);
  }
  const first = rounds[0];
  assert.ok(first);
  assert.deepEqual(first.beneficiaryAllocationSnapshot, [
    { memberId: creatorMembership.id, allocationBps: 7500 },
    { memberId: memberMembership.id, allocationBps: 2500 },
  ]);
  await ledger.postTransaction(
    {
      journalCode: "GENERAL",
      ...context,
      type: "TEST_FUNDING",
      idempotencyKey: "http-shared-cycle-funding",
      source: "isolated-http-shared-cycle",
      description: "Synthetic shared cycle funding",
      effectiveAt: new Date().toISOString(),
      entries: [
        { accountId: f.fundingId, direction: "DEBIT", amount: "40000", label: "Synthetic funding" },
        {
          accountId: f.walletA.ledgerAccountId,
          direction: "CREDIT",
          amount: "30000",
          label: "Synthetic wallet",
        },
        {
          accountId: f.walletB.ledgerAccountId,
          direction: "CREDIT",
          amount: "10000",
          label: "Synthetic wallet",
        },
      ],
    },
    creator.user.id,
  );
  for (const [actor, wallet, amount] of [
    [creator, f.walletA, "27500"],
    [member, f.walletB, "2500"],
  ] as const) {
    const contribution: { id: string; publicReference: string } | undefined =
      first.contributions.find((row) => row.member.userId === actor.user.id);
    assert.ok(contribution);
    const path: string = ["/v1/tontines/contributions/", contribution.publicReference].join("");
    await request(path + "/quote", f.stranger.token, 401, { sourceWalletId: wallet.id });
    const quote = await request(path + "/quote", actor.token, 201, { sourceWalletId: wallet.id });
    assert.equal(quote.payload.amountBase, amount);
    assert.equal(quote.payload.totalAmount, (BigInt(amount) + 440n).toString());
    const intent = { sourceWalletId: wallet.id, idempotencyKey: `http-cycle-${contribution.id}` };
    await request(path + "/initiate", actor.token, 201, intent);
    await request(path + "/initiate", actor.token, 201, intent);
    await request(path + "/initiate", actor.token, 409, {
      ...intent,
      idempotencyKey: "different-cycle-key",
    });
    const paid = await request(path + "/settle", actor.token, 201, {});
    assert.equal(paid.payload.status, "CONFIRMED");
    assert.deepEqual((await request(path + "/settle", actor.token, 201, {})).payload, paid.payload);
    assert.equal(
      await prisma.ledgerTransaction.count({
        where: { businessReference: contribution.publicReference, type: "TONTINE_CONTRIBUTION" },
      }),
      1,
    );
    assert.equal(
      await prisma.financialDocument.count({
        where: {
          userId: actor.user.id,
          sourceSnapshot: { path: ["contributionReference"], equals: contribution.publicReference },
        },
      }),
      1,
    );
  }
  assert.equal((await ledger.getBalance(group.collectionLedgerAccountId)).balance, "30000");
  const collected = await prisma.tontineRound.findUniqueOrThrow({ where: { id: first.id } });
  assert.equal(collected.confirmedGrossAmount, 30000n);
  assert.deepEqual(collected.beneficiaryAllocationSnapshot, first.beneficiaryAllocationSnapshot);
  const reconciliation = await request(root + "/rounds/1/reconciliation", creator.token, 200);
  assert.equal(reconciliation.payload.reconciled, true);
  // The scheduled date is genuinely future. Do not rewrite dates or mock clocks to force payment.
  await request(root + "/rounds/1/payout-prepare", creator.token, 409, {});
  assert.equal(await prisma.tontinePayout.count({ where: { roundId: first.id } }), 0);
  assert.equal((await ledger.getBalance(group.collectionLedgerAccountId)).balance, "30000");
  return { reference };
}
