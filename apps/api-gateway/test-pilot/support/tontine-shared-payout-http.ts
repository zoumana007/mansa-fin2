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
export async function exerciseSharedPayoutHttp(
  f: Fixture,
  suffix = "shared_due",
  mode: "TWO" | "THREE" | "INDIVISIBLE" | "EXACT" = "TWO",
) {
  const { prisma, ledger, creator, member, request } = f;
  const id = randomUUID(),
    past = new Date(Date.now() - 60_000);
  const context = { countryCode: "ML", currencyCode: "XOF", environment: "SANDBOX" };
  const participants = [
    {
      actor: creator,
      wallet: f.walletA,
      key: "a",
      bps: mode === "TWO" ? 7500 : mode === "THREE" ? 5000 : 3333,
      funding: mode === "TWO" ? 8000n : 6000n,
    },
    {
      actor: member,
      wallet: f.walletB,
      key: "b",
      bps: mode === "TWO" ? 2500 : mode === "THREE" ? 3000 : 3333,
      funding: mode === "TWO" ? 4000n : 6000n,
    },
  ];
  if (mode !== "TWO") {
    const third = await f.actor(`${suffix}_third`);
    await prisma.kycProfile.create({
      data: { userId: third.user.id, countryCode: "ML", level: "LEVEL_1", status: "APPROVED" },
    });
    const account = await prisma.ledgerAccount.create({
      data: {
        publicReference: `http_${suffix}_third`,
        ownerType: "USER",
        ownerId: third.user.id,
        type: "LIABILITY",
        normalBalance: "CREDIT",
        ...context,
      },
    });
    const wallet = await prisma.wallet.create({
      data: {
        publicReference: `wal_${suffix}_third`,
        ownerType: "USER",
        ownerId: third.user.id,
        ownerUserId: third.user.id,
        type: "MAIN",
        status: "ACTIVE",
        ledgerAccountId: account.id,
        ...context,
      },
    });
    participants.push({
      actor: third,
      wallet,
      key: "c",
      bps: mode === "THREE" ? 2000 : 3334,
      funding: 6000n,
    });
  }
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
      memberTargetCount: participants.length,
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
    participants.map(({ actor }, index) =>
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
  const allocation = members.map((row, index) => {
    const participant = participants[index];
    assert.ok(participant);
    return { memberId: row.id, allocationBps: participant.bps };
  });
  const share = await prisma.tontineParticipationShare.create({
    data: {
      tontineId: id,
      publicReference: `tns_http_${suffix}`,
      shareNumber: 1,
      payoutMode: "SHARED",
      status: "ACTIVE",
      createdByUserId: creator.user.id,
      holders: {
        create: allocation.map((item) => ({ ...item, acceptedAt: past })),
      },
    },
  });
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
        create: members.map((row, index) => {
          const participant = participants[index];
          assert.ok(participant);
          return {
            tontineId: id,
            memberId: row.id,
            publicReference: `tcn_http_${suffix}_${participant.key}`,
            amountBase: BigInt(participant.bps),
            amountDue: BigInt(participant.bps),
            dueAt: past,
          };
        }),
      },
    },
  });
  const root = `/v1/tontines/tnt_http_${suffix}/rounds/1/`;
  await request(root + "payout-prepare", creator.token, 409, {});
  const before = await Promise.all(
    participants.map(async ({ wallet }) =>
      BigInt((await ledger.getBalance(wallet.ledgerAccountId)).balance),
    ),
  );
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
        {
          accountId: f.fundingId,
          direction: "DEBIT",
          amount: participants.reduce((sum, item) => sum + item.funding, 0n).toString(),
          label: "Synthetic funding",
        },
        ...participants.map(({ wallet, funding }) => ({
          accountId: wallet.ledgerAccountId,
          direction: "CREDIT" as const,
          amount: funding.toString(),
          label: "Synthetic wallet",
        })),
      ],
    },
    creator.user.id,
  );
  for (const { actor, wallet, key } of participants) {
    const ref = `tcn_http_${suffix}_${key}`;
    const path = `/v1/tontines/contributions/${ref}`;
    await request(path + "/initiate", actor.token, 201, {
      sourceWalletId: wallet.id,
      idempotencyKey: `http-shared-${ref}`,
    });
    await request(path + "/settle", actor.token, 201, {});
  }
  const collected = await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } });
  assert.equal(collected.confirmedGrossAmount, 10000n);
  if (mode === "INDIVISIBLE") {
    const before = await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    });
    await request(root + "payout-entitlements", null, 401);
    await request(root + "payout-entitlements", f.stranger.token, 401);
    await request(root + "payout-entitlements", f.member.token, 401);
    const password = await f.actor(`${suffix}_password`, [], false);
    await request(root + "payout-entitlements", password.token, 403);
    const preview = await request(root + "payout-entitlements", creator.token, 200);
    assert.equal(preview.response.headers.get("cache-control"), "private, no-store");
    assert.equal(preview.payload.kind, "EXACT_ENTITLEMENT_PREVIEW");
    assert.equal(preview.payload.moneyMoved, false);
    assert.equal(preview.payload.persistedCredit, false);
    assert.equal(preview.payload.executionAvailable, false);
    assert.equal(preview.payload.requiresPrecisionLedger, true);
    const amounts = object(preview.payload.amounts);
    assert.equal(amounts.net, "9560");
    assert.ok(Array.isArray(amounts.allocations));
    for (const item of amounts.allocations) {
      const row = object(item),
        entitlement = object(row.entitlement);
      assert.equal(entitlement.unit, "MINOR_UNIT");
      assert.equal(entitlement.version, 1);
      assert.equal(
        BigInt(field(entitlement, "numerator")) * 10000n,
        9560n * BigInt(row.allocationBps as number) * BigInt(field(entitlement, "denominator")),
      );
    }
    assert.equal(JSON.stringify(preview.payload).includes('"accountId"'), false);
    assert.equal(JSON.stringify(preview.payload).includes('"walletId"'), false);
    await request(root + "payout-prepare", creator.token, 409, {});
    await request(root + "payout-execute", creator.token, 409, {});
    assert.equal(await prisma.tontinePayout.count({ where: { roundId: round.id } }), 0);
    assert.equal((await ledger.getBalance(collection.id)).balance, "10000");
    assert.deepEqual(
      await prisma.ledgerTransaction.findMany({
        orderBy: { id: "asc" },
        include: { entries: { orderBy: { id: "asc" } } },
      }),
      before,
    );
    return;
  }
  if (mode === "EXACT")
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: true },
    });
  const prepared = await request(root + "payout-prepare", creator.token, 201, {});
  const reference = field(prepared.payload, "publicReference");
  const review = { choice: "APPROVE", note: "Independent shared payout review" };
  await request(root + "payout-execute", creator.token, 409, {});
  await request(root + "payout-fraud-review", f.fraud.token, 409, review);
  await request(root + "payout-compliance-review", creator.token, 401, review);
  await request(root + "payout-compliance-review", f.compliance.token, 201, review);
  await request(root + "payout-fraud-review", f.fraud.token, 201, review);
  if (mode === "EXACT") {
    const dossier = await prisma.tontinePayout.findUniqueOrThrow({ where: { roundId: round.id } });
    const unrelated = await prisma.ledgerTransaction.findFirstOrThrow({
      where: { type: "TONTINE_CONTRIBUTION" },
    });
    await assert.rejects(
      prisma.tontinePayout.update({
        where: { id: dossier.id },
        data: {
          status: "PAID",
          paidAt: new Date(),
          ledgerTransactionId: unrelated.id,
        },
      }),
      /Exact payout Ledger proof is invalid/,
    );
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: false },
    });
    await request(root + "payout-execute", creator.token, 409, {});
    assert.equal((await ledger.getBalance(collection.id)).balance, "10000");
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: true },
    });
  }
  const restricted = participants.at(-1);
  assert.ok(restricted);
  await prisma.kycProfile.update({
    where: { userId: restricted.actor.user.id },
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
    where: { userId: restricted.actor.user.id },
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
    participants.length,
  );
  assert.equal(
    await prisma.notification.count({
      where: { businessReference: reference, type: "tontine.payout.paid" },
    }),
    participants.length,
  );
  const paidRound = await prisma.tontineRound.findUniqueOrThrow({ where: { id: round.id } });
  assert.equal(paidRound.payoutStatus, "PAID");
  assert.deepEqual(paidRound.beneficiaryAllocationSnapshot, allocation);
  const expectedReceived =
    mode === "EXACT"
      ? ["3186", "3186", "3187"]
      : mode === "TWO"
        ? ["7170", "2390"]
        : ["4780", "2868", "1912"];
  const fractions = mode === "EXACT" ? [3480, 3480, 3040] : [0, 0, 0];
  for (const [index, { actor, wallet, bps, funding }] of participants.entries()) {
    const amount = expectedReceived[index];
    assert.ok(typeof amount === "string");
    const receipt = await request(root + "payout-receipt", actor.token, 200);
    const snapshot = object(receipt.payload.sourceSnapshot);
    assert.equal(snapshot.amountReceived, amount);
    assert.equal(snapshot.allocationBps, bps);
    assert.equal(snapshot.netAmount, "9560");
    if (mode === "EXACT") {
      assert.equal(snapshot.allocationPolicy, "EXACT_FRACTIONAL_V1");
      assert.equal(snapshot.amountReceivedFractionalAtoms, fractions[index]);
    }
    assert.equal(receipt.response.headers.get("cache-control"), "private, no-store");
    const pdf = await fetch(f.base + root + "payout-receipt/pdf", {
      headers: { authorization: `Bearer ${actor.token}` },
    });
    assert.equal(pdf.status, 200);
    assert.equal(pdf.headers.get("cache-control"), "private, no-store");
    assert.match(pdf.headers.get("content-type") ?? "", /application\/pdf/);
    assert.equal(
      Buffer.from(await pdf.arrayBuffer())
        .subarray(0, 5)
        .toString(),
      "%PDF-",
    );
    const initial = before[index];
    assert.ok(typeof initial === "bigint");
    assert.equal(
      (await ledger.getBalance(wallet.ledgerAccountId)).balance,
      (initial + funding - BigInt(bps) - 440n + BigInt(amount)).toString(),
    );
    if (mode === "EXACT") {
      const exact = (await ledger.getBalance(wallet.ledgerAccountId)).exactBalance;
      const atoms =
        (initial + funding - BigInt(bps) - 440n + BigInt(amount)) * 10000n +
        BigInt(fractions[index] ?? 0);
      assert.equal(BigInt(exact.numerator) * 10000n, atoms * BigInt(exact.denominator));
    }
  }
  await request(root + "payout-receipt", f.stranger.token, 409);
  if (mode === "EXACT")
    await prisma.ledgerJournal.update({
      where: { code: "GENERAL" },
      data: { fractionalPostingEnabled: false },
    });
}
