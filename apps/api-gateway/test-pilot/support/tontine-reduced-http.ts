import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { PrismaService } from "../../src/database/prisma.service.js";
import type { LedgerService } from "../../src/ledger/ledger.service.js";
import type { Prisma } from "../../src/generated/prisma/client.js";
import { payoutSnapshotHash } from "../../src/tontine/tontine-payout-policy.js";
import { exerciseDeferredApplicationHttp } from "./tontine-deferred-http.js";

interface Actor {
  user: { id: string };
  token: string;
  assignment: { id: string };
}
interface Wallet {
  id: string;
  ledgerAccountId: string;
}
export interface Fixture {
  prisma: PrismaService;
  ledger: LedgerService;
  base: string;
  creator: Actor;
  member: Actor;
  compliance: Actor;
  fraud: Actor;
  stranger: Actor;
  walletA: Wallet;
  walletB: Wallet;
  pricingId: string;
  fundingId: string;
  actor: (name: string, codes?: string[], mfa?: boolean) => Promise<Actor>;
  request: (
    path: string,
    token: string | null,
    expected: number,
    body?: unknown,
  ) => Promise<{ response: Response; payload: Record<string, unknown> }>;
}
function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
}
function object(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

/** All workflow mutations use production HTTP routes. Only the initial fixture is seeded. */
export async function exerciseRefundReplanHttp(
  f: Fixture,
  mode: "REDUCED_PAYOUT" | "DEFER" = "REDUCED_PAYOUT",
  secondRoundAlreadyDue = false,
  shared = false,
  exact = false,
) {
  const { prisma, ledger, request, creator, member, compliance, fraud } = f;
  assert.ok(!shared || mode === "REDUCED_PAYOUT");
  assert.ok(!exact || shared);
  const prefix = exact
    ? "reduced_exact"
    : mode === "DEFER"
      ? "deferred"
      : shared
        ? "reduced_shared"
        : "reduced";
  const initialExactA = (await ledger.getBalance(f.walletA.ledgerAccountId)).exactBalance;
  const initialExactB = (await ledger.getBalance(f.walletB.ledgerAccountId)).exactBalance;
  const initialAtomsA =
    (BigInt(initialExactA.numerator) * 10000n) / BigInt(initialExactA.denominator);
  const initialAtomsB =
    (BigInt(initialExactB.numerator) * 10000n) / BigInt(initialExactB.denominator);
  const walletABefore = BigInt((await ledger.getBalance(f.walletA.ledgerAccountId)).balance);
  const walletBBefore = BigInt((await ledger.getBalance(f.walletB.ledgerAccountId)).balance);
  const context = { countryCode: "ML", environment: "SANDBOX" },
    moneyContext = { ...context, currencyCode: "XOF" };
  const past = new Date(Date.now() - 60_000),
    expiresAt = new Date(Date.now() + 600_000).toISOString();
  const checker = await f.actor(`${prefix}_refund_checker`, ["tontine.compliance.review"]);
  const refundExecutor = await f.actor(`${prefix}_refund_executor`, ["tontine.refund.execute"]);
  const maker = await f.actor(`${prefix}_maker`, ["tontine.compliance.review"]);
  const id = randomUUID();
  const collection = await prisma.ledgerAccount.create({
    data: {
      publicReference: `http_${prefix}_collection`,
      ownerType: "TECHNICAL",
      ownerId: id,
      subtype: "TONTINE_COLLECTION",
      type: "LIABILITY",
      normalBalance: "CREDIT",
      ...moneyContext,
    },
  });
  const group = await prisma.tontine.create({
    data: {
      id,
      publicReference: `tnt_http_${prefix}`,
      name: `${prefix} HTTP fixture`,
      type: "ROTATING_STANDARD",
      status: "ACTIVE",
      creatorUserId: creator.user.id,
      collectionLedgerAccountId: collection.id,
      ...moneyContext,
      contributionAmount: 10000n,
      frequency: "MONTHLY",
      memberTargetCount: 2,
      minMemberCount: 2,
      maxMemberCount: 20,
      termsVersion: `${prefix}_http_v1`,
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
  const [a, b] = await Promise.all(
    [creator, member].map((actor, i) =>
      prisma.tontineMember.create({
        data: {
          tontineId: id,
          userId: actor.user.id,
          status: "ACTIVE",
          rotationPosition: i + 1,
          role: i === 0 ? "CREATOR" : "MEMBER",
          termsVersionAccepted: `${prefix}_http_v1`,
          termsAcceptedAt: past,
          joinedAt: past,
        },
      }),
    ),
  );
  assert.ok(a && b);
  const allocations = [
    { memberId: a.id, allocationBps: exact ? 3333 : 7500 },
    { memberId: b.id, allocationBps: exact ? 6667 : 2500 },
  ];
  const share = shared
    ? await prisma.tontineParticipationShare.create({
        data: {
          tontineId: id,
          publicReference: `tns_http_${prefix}`,
          shareNumber: 1,
          payoutMode: "SHARED",
          status: "ACTIVE",
          createdByUserId: creator.user.id,
          holders: { create: allocations.map((item) => ({ ...item, acceptedAt: past })) },
        },
      })
    : null;
  const round = await prisma.tontineRound.create({
    data: {
      tontineId: id,
      roundNumber: 1,
      beneficiaryMemberId: share === null ? a.id : null,
      ...(share === null
        ? {}
        : {
            beneficiaryParticipationShareId: share.id,
            beneficiaryAllocationSnapshot: allocations,
          }),
      opensAt: past,
      dueAt: past,
      ...(mode === "DEFER" ? { graceEndsAt: new Date(past.getTime() + 30_000) } : {}),
      expectedGrossAmount: 20000n,
      confirmedGrossAmount: 20000n,
      payoutStatus: "PENDING_REVIEW",
    },
  });
  await prisma.tontineRound.create({
    data: {
      tontineId: id,
      roundNumber: 2,
      beneficiaryMemberId: b.id,
      opensAt: new Date(Date.now() + (secondRoundAlreadyDue ? -40_000 : 86400000)),
      dueAt: new Date(Date.now() + (secondRoundAlreadyDue ? -30_000 : 172800000)),
      expectedGrossAmount: 20000n,
      ...(secondRoundAlreadyDue
        ? {
            contributions: {
              create: [a, b].map((member) => ({
                tontineId: id,
                memberId: member.id,
                publicReference: `tnc_reduced_last_${member.id.replaceAll("-", "")}`,
                amountBase: 10000n,
                amountDue: 10000n,
                dueAt: new Date(Date.now() - 30_000),
              })),
            },
          }
        : {}),
    },
  });
  const posting = {
    journalCode: "GENERAL",
    ...moneyContext,
    effectiveAt: past.toISOString(),
    source: `isolated-${prefix}-http`,
    description: `Isolated ${prefix} HTTP funds`,
  };
  await ledger.postTransaction(
    {
      ...posting,
      type: "TEST_FUNDING",
      idempotencyKey: `http-${prefix}-funding`,
      entries: [
        { accountId: f.fundingId, direction: "DEBIT", amount: "20000", label: "Synthetic funding" },
        {
          accountId: f.walletA.ledgerAccountId,
          direction: "CREDIT",
          amount: "10000",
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
  let contributionB = "";
  for (const [m, wallet] of [
    [a, f.walletA],
    [b, f.walletB],
  ] as const) {
    const reference = `tnc_${m.id.replaceAll("-", "")}`;
    const collected = await ledger.postTransaction(
      {
        ...posting,
        type: "TONTINE_CONTRIBUTION",
        businessReference: reference,
        idempotencyKey: `${prefix}-http-${m.id}`,
        entries: [
          {
            accountId: wallet.ledgerAccountId,
            direction: "DEBIT",
            amount: "10000",
            label: "Contribution",
          },
          { accountId: collection.id, direction: "CREDIT", amount: "10000", label: "Collection" },
        ],
      },
      m.userId,
    );
    assert.ok(collected);
    await prisma.tontineContribution.create({
      data: {
        publicReference: reference,
        tontineId: id,
        roundId: round.id,
        memberId: m.id,
        sourceWalletId: wallet.id,
        amountBase: 10000n,
        amountDue: 10000n,
        status: "CONFIRMED",
        ledgerTransactionId: collected.id,
        dueAt: past,
        confirmedAt: past,
      },
    });
    if (m.id === b.id) contributionB = reference;
  }
  const root = `/v1/tontines/${group.publicReference}`,
    query = `?${new URLSearchParams(context)}`;
  if (exact)
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: true },
    });
  await request(root + "/rounds/1/payout-prepare", creator.token, 201, {});
  const historical = await prisma.tontinePayout.findUniqueOrThrow({ where: { roundId: round.id } });
  const preparedRefund = await request(
    `${root}/contributions/${contributionB}/refund-instructions`,
    compliance.token,
    201,
    {
      ...context,
      amount: "5000",
      idempotencyKey: `${prefix}-http-refund`,
      note: "Partial principal refund",
    },
  );
  const refundRef = field(preparedRefund.payload, "publicReference"),
    refundPath = `${root}/refund-instructions/${refundRef}`;
  const review = { ...context, choice: "APPROVE", note: "Independent refund review" };
  await request(refundPath + "/compliance-review", checker.token, 201, review);
  await request(refundPath + "/fraud-review", fraud.token, 201, review);
  const release = await request(refundPath + "/consent", creator.token, 201, {
    ...context,
    expiresAt,
  });
  const releaseRef = field(release.payload, "publicReference");
  await request(`${root}/refund-consents/${releaseRef}/votes`, creator.token, 201, {
    ...context,
    choice: "APPROVE",
  });
  await request(`${root}/refund-consents/${releaseRef}/votes`, member.token, 201, {
    ...context,
    choice: "APPROVE",
  });
  const refundPreview = await request(
    refundPath + "/settlement-preview" + query,
    refundExecutor.token,
    200,
  );
  const refundIntent = {
    ...context,
    expectedSnapshotHash: field(refundPreview.payload, "snapshotHash"),
    note: "Execute verified refund",
  };
  const refunded = await request(
    refundPath + "/settlement",
    refundExecutor.token,
    201,
    refundIntent,
  );
  assert.equal(refunded.payload.status, "PAID");
  assert.equal((await ledger.getBalance(collection.id)).balance, "15000");
  const walletBBalance = (await ledger.getBalance(f.walletB.ledgerAccountId)).balance;
  assert.equal(walletBBalance, (walletBBefore + 5000n).toString());
  const refundReplay = await request(
    refundPath + "/settlement",
    refundExecutor.token,
    201,
    refundIntent,
  );
  assert.equal(refundReplay.payload.publicReference, refunded.payload.publicReference);
  const preview = await request(
    root + "/rounds/1/refund-replan-preview" + query,
    compliance.token,
    200,
  );
  assert.equal(preview.payload.remainingGross, "15000");
  const proposed = await request(root + "/rounds/1/refund-replans", compliance.token, 201, {
    ...context,
    mode,
    ...(mode === "DEFER" ? { newDueAt: new Date(Date.now() + 43_200_000).toISOString() } : {}),
    expectedEvidenceHash: field(preview.payload, "evidenceHash"),
    expiresAt,
    note: `${prefix} after refunded principal`,
  });
  const decisionRef = field(proposed.payload, "publicReference"),
    planHash = field(object(proposed.payload.payload), "snapshotHash");
  const liveDecision = await prisma.tontineDecision.findUniqueOrThrow({
    where: { publicReference: decisionRef },
  });
  assert.equal(liveDecision.status, "VOTING");
  const clockProof = await prisma.$queryRaw<
    { status: string; live: boolean }[]
  >`SELECT status::text AS status, expires_at > clock_timestamp() AS live FROM tontine_decisions WHERE id = ${liveDecision.id}::uuid`;
  assert.deepEqual(clockProof, [{ status: "VOTING", live: true }]);
  const votesPath = `${root}/refund-replans/${decisionRef}/votes`,
    vote = { ...context, choice: "APPROVE", expectedSnapshotHash: planHash };
  await request(votesPath, creator.token, 201, vote);
  if (mode === "DEFER") {
    await exerciseDeferredApplicationHttp(f, {
      root,
      query,
      context,
      decisionRef,
      planHash,
      votesPath,
      vote,
      maker,
      checker,
      refundExecutor,
      roundId: round.id,
      groupId: group.id,
      collectionId: collection.id,
      historical,
    });
    return;
  }
  const executor = await f.actor(`${prefix}_executor`, ["tontine.payout.reduced.execute"]);
  const noMfa = await f.actor(`${prefix}_password`, ["tontine.payout.reduced.execute"], false);
  const preparePath = `${root}/refund-replans/${decisionRef}/reduced-preparation`,
    prepareIntent = { ...context, expectedSnapshotHash: planHash, note: "Prepare reduced payout" };
  await request(preparePath, maker.token, 409, prepareIntent);
  const accepted = await request(votesPath, member.token, 201, vote);
  assert.equal(accepted.payload.status, "APPROVED");
  const prepared = await request(preparePath, maker.token, 201, prepareIntent);
  const preparationRef = field(prepared.payload, "publicReference"),
    hash = field(prepared.payload, "snapshotHash"),
    dossier = `${root}/reduced-preparations/${preparationRef}`;
  assert.equal(prepared.payload.remainingGross, "15000");
  assert.equal(prepared.payload.moneyMoved, false);
  assert.equal(prepared.payload.allocationPolicy, exact ? "EXACT_FRACTIONAL_V1" : "EXACT_V1");
  const replayPreparation = await request(preparePath, maker.token, 201, prepareIntent);
  assert.equal(replayPreparation.payload.publicReference, preparationRef);
  const reviewIntent = {
    ...context,
    expectedSnapshotHash: hash,
    approve: true,
    note: "New independent reduced review",
  };
  await request(dossier + "/fraud-review", fraud.token, 409, reviewIntent);
  await request(dossier + "/compliance-review", maker.token, 401, reviewIntent);
  await request(dossier + "/compliance-review", checker.token, 409, {
    ...reviewIntent,
    expectedSnapshotHash: "f".repeat(64),
  });
  await request(dossier + "/compliance-review", checker.token, 201, reviewIntent);
  await request(dossier + "/fraud-review", fraud.token, 201, reviewIntent);
  assert.equal((await ledger.getBalance(collection.id)).balance, "15000");
  const intent = {
    ...context,
    expectedSnapshotHash: hash,
    note: "Execute reviewed reduced payout",
  };
  await request(dossier + "/execute", noMfa.token, 403, intent);
  await request(dossier + "/execute", refundExecutor.token, 403, intent);
  await request(dossier + "/execute", executor.token, 400, { ...intent, amount: "1" });
  await request(dossier + "/execute", executor.token, 409, {
    ...intent,
    expectedSnapshotHash: "f".repeat(64),
  });
  await request(
    dossier + "/execution" + `?${new URLSearchParams({ ...context, countryCode: "FR" })}`,
    executor.token,
    401,
  );
  const before = await request(dossier + "/execution" + query, executor.token, 200);
  assert.equal(before.payload.moneyMoved, false);
  if (exact) {
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: false },
    });
    await request(dossier + "/execute", executor.token, 409, intent);
    assert.equal((await ledger.getBalance(collection.id)).balance, "15000");
    assert.equal(
      await prisma.tontineReducedPayoutSettlement.count({ where: { roundId: round.id } }),
      0,
    );
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: true },
    });
  }
  if (shared) {
    const preparation = await prisma.tontineReducedPayoutPreparation.findUniqueOrThrow({
      where: { publicReference: preparationRef },
    });
    if (exact) {
      const changed = object(structuredClone(preparation.snapshot));
      const amounts = object(object(changed.payout).amounts);
      assert.ok(Array.isArray(amounts.allocations));
      object(amounts.allocations[0]).fractionalAtoms = 8481;
      await assert.rejects(
        prisma.tontineReducedPayoutPreparation.create({
          data: {
            id: randomUUID(),
            publicReference: "tnrp_http_exact_forged",
            decisionId: preparation.decisionId,
            roundId: round.id,
            preparedByUserId: preparation.preparedByUserId,
            snapshot: changed as Prisma.InputJsonObject,
            snapshotHash: payoutSnapshotHash(changed),
          },
        }),
        /Invalid reduced shared allocation/,
      );
    }
    const beforeEntries = await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    });
    const frozenRound = await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } });
    await prisma.kycProfile.update({
      where: { userId: member.user.id },
      data: { status: "SUSPENDED" },
    });
    await request(dossier + "/execute", executor.token, 409, intent);
    assert.equal(
      await prisma.tontineReducedPayoutSettlement.count({ where: { roundId: round.id } }),
      0,
    );
    assert.equal((await ledger.getBalance(collection.id)).balance, "15000");
    assert.deepEqual(
      await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } }),
      frozenRound,
    );
    assert.deepEqual(
      await prisma.tontineReducedPayoutPreparation.findUniqueOrThrow({
        where: { id: preparation.id },
      }),
      preparation,
    );
    assert.deepEqual(
      await prisma.ledgerTransaction.findMany({
        orderBy: { id: "asc" },
        include: { entries: { orderBy: { id: "asc" } } },
      }),
      beforeEntries,
    );
    await prisma.kycProfile.update({
      where: { userId: member.user.id },
      data: { status: "APPROVED" },
    });
  }
  const [actual, concurrent] = await Promise.all([
    request(dossier + "/execute", executor.token, 201, intent),
    request(dossier + "/execute", executor.token, 201, intent),
  ]);
  assert.equal(concurrent.payload.publicReference, actual.payload.publicReference);
  assert.equal(actual.payload.moneyMoved, true);
  assert.equal(actual.payload.status, "PAID");
  const again = await request(dossier + "/execute", executor.token, 201, intent);
  assert.equal(again.payload.publicReference, actual.payload.publicReference);
  const settlementReference = field(actual.payload, "publicReference");
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { businessReference: settlementReference, type: "TONTINE_PAYOUT" },
    }),
    1,
  );
  assert.equal(
    await prisma.financialDocument.count({
      where: { sourceSnapshot: { path: ["payoutReference"], equals: settlementReference } },
    }),
    shared ? 2 : 1,
  );
  assert.equal(
    await prisma.notification.count({
      where: { type: "tontine.payout.paid", businessReference: settlementReference },
    }),
    shared ? 2 : 1,
  );
  assert.equal(
    await prisma.tontineReducedPayoutSettlement.count({ where: { roundId: round.id } }),
    1,
  );
  assert.equal((await ledger.getBalance(collection.id)).balance, "0");
  assert.equal(
    (await ledger.getBalance(f.walletA.ledgerAccountId)).balance,
    (exact
      ? (initialAtomsA + 48528480n) / 10000n
      : walletABefore + (shared ? 10920n : 14560n)
    ).toString(),
  );
  assert.equal(
    (await ledger.getBalance(f.walletB.ledgerAccountId)).balance,
    (exact
      ? (initialAtomsB + 50000000n + 97071520n) / 10000n
      : BigInt(walletBBalance) + (shared ? 3640n : 0n)
    ).toString(),
  );
  if (exact) {
    for (const [wallet, expected] of [
      [f.walletA, initialAtomsA + 48528480n],
      [f.walletB, initialAtomsB + 50000000n + 97071520n],
    ] as const) {
      const balance = (await ledger.getBalance(wallet.ledgerAccountId)).exactBalance;
      assert.equal(BigInt(balance.numerator) * 10000n, expected * BigInt(balance.denominator));
    }
    // Confirmed history must remain readable and idempotent after the gate closes.
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: false },
    });
    assert.equal(
      (await request(dossier + "/execute", executor.token, 201, intent)).payload.publicReference,
      settlementReference,
    );
  }
  assert.equal(
    (await prisma.tontineDecision.findUniqueOrThrow({ where: { publicReference: decisionRef } }))
      .status,
    "EXECUTED",
  );
  assert.equal(
    (await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } })).confirmedGrossAmount,
    20000n,
  );
  assert.deepEqual(
    await prisma.tontinePayout.findUniqueOrThrow({ where: { roundId: round.id } }),
    historical,
  );
  await request(root + "/rounds/1/payout-execute", creator.token, 409, {});
  const receipt = await request(dossier + "/receipt", creator.token, 200);
  assert.equal(
    field(object(receipt.payload.sourceSnapshot), "amountReceived"),
    exact ? "4852" : shared ? "10920" : "14560",
  );
  if (exact)
    assert.equal(object(receipt.payload.sourceSnapshot).amountReceivedFractionalAtoms, 8480);
  if (exact) {
    const history = await fetch(f.base + root + "/payouts", {
      headers: { authorization: `Bearer ${creator.token}` },
    });
    assert.equal(history.status, 200);
    const rows: unknown = await history.json();
    assert.ok(Array.isArray(rows));
    const paid = rows.map(object).find((item) => item.publicReference === settlementReference);
    assert.ok(paid);
    assert.equal(paid.allocationPolicy, "EXACT_FRACTIONAL_V1");
    const allocations = object(paid.amounts).allocations;
    assert.ok(Array.isArray(allocations));
    const byMember = new Map(
      allocations.map((item) => {
        const part = object(item);
        return [part.memberId, part.fractionalAtoms];
      }),
    );
    assert.equal(byMember.get(a.id), 8480);
    assert.equal(byMember.get(b.id), 1520);
  }
  assert.equal(receipt.response.headers.get("cache-control"), "private, no-store");
  if (shared) {
    const otherReceipt = await request(dossier + "/receipt", member.token, 200);
    const proof = object(otherReceipt.payload.sourceSnapshot);
    assert.equal(proof.amountReceived, exact ? "9707" : "3640");
    assert.equal(proof.allocationPolicy, exact ? "EXACT_FRACTIONAL_V1" : undefined);
    if (exact) assert.equal(proof.amountReceivedFractionalAtoms, 1520);
    assert.equal(proof.netAmount, "14560");
    assert.equal(otherReceipt.response.headers.get("cache-control"), "private, no-store");
    assert.notEqual(otherReceipt.payload.publicReference, receipt.payload.publicReference);
    const otherPdf = await fetch(f.base + dossier + "/receipt/pdf", {
      headers: { authorization: `Bearer ${member.token}` },
    });
    assert.equal(otherPdf.status, 200);
    assert.equal(
      Buffer.from(await otherPdf.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      "%PDF-",
    );
    assert.equal(
      (await request(dossier + "/receipt", member.token, 200)).payload.publicReference,
      otherReceipt.payload.publicReference,
    );
    const paidRound = await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } });
    assert.deepEqual(paidRound.beneficiaryAllocationSnapshot, allocations);
    assert.equal(paidRound.beneficiaryParticipationShareId, share?.id);
  } else await request(dossier + "/receipt", member.token, 401);
  await request(dossier + "/receipt", f.stranger.token, 401);
  const pdf = await fetch(f.base + dossier + "/receipt/pdf", {
    headers: { authorization: `Bearer ${creator.token}` },
  });
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers.get("content-type") ?? "", /application\/pdf/);
  assert.equal(pdf.headers.get("x-content-type-options"), "nosniff");
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    "%PDF-",
  );
}
