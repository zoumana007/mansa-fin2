import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";

function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
}
function object(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value));
  return value as Record<string, unknown>;
}

/** Seed a separate already-due group; all collection/review/payment mutations use HTTP. */
export async function exerciseSharedPayoutHttp(f: Fixture, suffix = "shared_due") {
  const { prisma, ledger, creator, member, request } = f;
  const id = randomUUID(),
    past = new Date(Date.now() - 60_000);
  const context = { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" };
  const collection = await prisma.ledgerAccount.create({
    data: {
      publicReference: `http_${suffix}_collection`,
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
      publicReference: `tnt_http_${suffix}`,
      name: "Shared payout due fixture",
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
      termsVersion: "shared_due_v1",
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
          termsVersionAccepted: "shared_due_v1",
          termsAcceptedAt: past,
          joinedAt: past,
        },
      }),
    ),
  );
  const [a, b] = members;
  assert.ok(a && b);
  const share = await prisma.tontineParticipationShare.create({
    data: {
      tontineId: id,
      publicReference: `tns_http_${suffix}`,
      shareNumber: 1,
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
  const allocation = [
    { memberId: a.id, allocationBps: 7500 },
    { memberId: b.id, allocationBps: 2500 },
  ];
  const round = await prisma.tontineRound.create({
    data: {
      tontineId: id,
      roundNumber: 1,
      opensAt: past,
      dueAt: past,
      expectedGrossAmount: 10000n,
      beneficiaryParticipationShareId: share.id,
      beneficiaryAllocationSnapshot: allocation,
      payoutStatus: "PENDING_REVIEW",
      contributions: {
        create: [
          {
            tontineId: id,
            memberId: a.id,
            publicReference: `tcn_http_${suffix}_a`,
            amountBase: 7500n,
            amountDue: 7500n,
            dueAt: past,
          },
          {
            tontineId: id,
            memberId: b.id,
            publicReference: `tcn_http_${suffix}_b`,
            amountBase: 2500n,
            amountDue: 2500n,
            dueAt: past,
          },
        ],
      },
    },
  });
  const root = `/v1/tontines/tnt_http_${suffix}/rounds/1/`;
  await request(root + "payout-prepare", creator.token, 409, {});
  const before = await Promise.all(
    [f.walletA, f.walletB].map(async (wallet) =>
      BigInt((await ledger.getBalance(wallet.ledgerAccountId)).balance),
    ),
  );
  const [initialA, initialB] = before;
  assert.ok(typeof initialA === "bigint" && typeof initialB === "bigint");
  await ledger.postTransaction(
    {
      journalCode: "GENERAL",
      ...context,
      type: "TEST_FUNDING",
      idempotencyKey: `http-${suffix}-funding`,
      source: "isolated-http",
      description: "Synthetic co-holder funding",
      effectiveAt: past.toISOString(),
      entries: [
        { accountId: f.fundingId, direction: "DEBIT", amount: "12000", label: "Synthetic funding" },
        {
          accountId: f.walletA.ledgerAccountId,
          direction: "CREDIT",
          amount: "8000",
          label: "Synthetic wallet",
        },
        {
          accountId: f.walletB.ledgerAccountId,
          direction: "CREDIT",
          amount: "4000",
          label: "Synthetic wallet",
        },
      ],
    },
    creator.user.id,
  );
  for (const [actor, wallet, ref] of [
    [creator, f.walletA, `tcn_http_${suffix}_a`],
    [member, f.walletB, `tcn_http_${suffix}_b`],
  ] as const) {
    const path = `/v1/tontines/contributions/${ref}`;
    await request(path + "/initiate", actor.token, 201, {
      sourceWalletId: wallet.id,
      idempotencyKey: `http-shared-${ref}`,
    });
    await request(path + "/settle", actor.token, 201, {});
  }
  const collected = await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } });
  assert.equal(collected.confirmedGrossAmount, 10000n);
  const prepared = await request(root + "payout-prepare", creator.token, 201, {});
  const reference = field(prepared.payload, "publicReference");
  const review = { choice: "APPROVE", note: "Independent shared payout review" };
  await request(root + "payout-execute", creator.token, 409, {});
  await request(root + "payout-fraud-review", f.fraud.token, 409, review);
  await request(root + "payout-compliance-review", creator.token, 401, review);
  await request(root + "payout-compliance-review", f.compliance.token, 201, review);
  await request(root + "payout-fraud-review", f.fraud.token, 201, review);
  await prisma.kycProfile.update({
    where: { userId: member.user.id },
    data: { status: "SUSPENDED" },
  });
  await request(root + "payout-execute", creator.token, 409, {});
  assert.equal((await ledger.getBalance(collection.id)).balance, "10000");
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { businessReference: reference, type: "TONTINE_PAYOUT" },
    }),
    0,
  );
  await prisma.kycProfile.update({
    where: { userId: member.user.id },
    data: { status: "APPROVED" },
  });
  const [paid, concurrent] = await Promise.all([
    request(root + "payout-execute", creator.token, 201, {}),
    request(root + "payout-execute", creator.token, 201, {}),
  ]);
  assert.equal(paid.payload.status, "PAID");
  assert.equal(concurrent.payload.ledgerTransactionId, paid.payload.ledgerTransactionId);
  assert.equal(
    (await request(root + "payout-execute", creator.token, 201, {})).payload.ledgerTransactionId,
    paid.payload.ledgerTransactionId,
  );
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { businessReference: reference, type: "TONTINE_PAYOUT" },
    }),
    1,
  );
  assert.equal((await ledger.getBalance(collection.id)).balance, "0");
  assert.equal(
    await prisma.financialDocument.count({
      where: { sourceSnapshot: { path: ["payoutReference"], equals: reference } },
    }),
    2,
  );
  assert.equal(
    await prisma.notification.count({
      where: { businessReference: reference, type: "tontine.payout.paid" },
    }),
    2,
  );
  const paidRound = await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } });
  assert.equal(paidRound.payoutStatus, "PAID");
  assert.deepEqual(paidRound.beneficiaryAllocationSnapshot, allocation);
  for (const [actor, amount, bps] of [
    [creator, "7170", 7500],
    [member, "2390", 2500],
  ] as const) {
    const receipt = await request(root + "payout-receipt", actor.token, 200);
    const snapshot = object(receipt.payload.sourceSnapshot);
    assert.equal(snapshot.amountReceived, amount);
    assert.equal(snapshot.allocationBps, bps);
    assert.equal(snapshot.netAmount, "9560");
    assert.equal(receipt.response.headers.get("cache-control"), "private, no-store");
    const pdf = await fetch(f.base + root + "payout-receipt/pdf", {
      headers: { authorization: `Bearer ${actor.token}` },
    });
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get("content-type") ?? "", /application\/pdf/);
    assert.equal(
      Buffer.from(await pdf.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      "%PDF-",
    );
  }
  await request(root + "payout-receipt", f.stranger.token, 409);
  assert.equal(
    (await ledger.getBalance(f.walletA.ledgerAccountId)).balance,
    (initialA + 7230n).toString(),
  );
  assert.equal(
    (await ledger.getBalance(f.walletB.ledgerAccountId)).balance,
    (initialB + 3450n).toString(),
  );
}
