import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { ConflictException } from "@nestjs/common";
import type { PrismaService } from "../../src/database/prisma.service.js";
import type { TontineService } from "../../src/tontine/tontine.service.js";
import { ledgerBalanceAtoms, ledgerBalanceSum } from "../../src/ledger/ledger-balance.js";
import { EXACT_LEDGER_SCALE } from "../../src/ledger/exact-ledger-precision.js";

interface Actor {
  userId: string;
  accessToken: string;
}
interface Fixture {
  prisma: PrismaService;
  service: TontineService;
  baseUrl: string;
  actor: Actor;
  other: Actor;
  wallet: { id: string; ledgerAccountId: string };
  operatingId: string;
  suffix: string;
}

/** Isolated fixtures, real HTTP contract and real transactional ledger. */
export async function exerciseContributionIdempotency(f: Fixture) {
  const { prisma, service, actor, other, wallet, suffix } = f;
  const context = { currencyCode: "XOF", countryCode: "ML", environment: "test" };
  const groupId = randomUUID();
  const collection = await prisma.ledgerAccount.create({
    data: {
      ...context,
      publicReference: `led_tcn_${suffix}`,
      ownerType: "TECHNICAL",
      ownerId: groupId,
      type: "LIABILITY",
      subtype: "TONTINE_COLLECTION",
      normalBalance: "CREDIT",
    },
  });
  const group = await prisma.tontine.create({
    data: {
      ...context,
      id: groupId,
      publicReference: `tnt_p2_${suffix}`,
      name: "P2 contributions",
      type: "ROTATING_STANDARD",
      status: "ACTIVE",
      creatorUserId: actor.userId,
      collectionLedgerAccountId: collection.id,
      contributionAmount: 10n,
      frequency: "MONTHLY",
      memberTargetCount: 2,
      minMemberCount: 2,
      maxMemberCount: 20,
      termsVersion: "pilot-p2-v1",
    },
  });
  const member = await prisma.tontineMember.create({
    data: {
      tontineId: group.id,
      userId: actor.userId,
      status: "ACTIVE",
      role: "CREATOR",
      joinedAt: new Date(),
      termsAcceptedAt: new Date(),
      termsVersionAccepted: group.termsVersion,
    },
  });
  let roundNumber = 0;
  const make = async (label: string, amount = 10n) => {
    const round = await prisma.tontineRound.create({
      data: {
        tontineId: group.id,
        roundNumber: ++roundNumber,
        opensAt: new Date(),
        dueAt: new Date(Date.now() + 86_400_000),
        expectedGrossAmount: amount,
      },
    });
    return prisma.tontineContribution.create({
      data: {
        tontineId: group.id,
        roundId: round.id,
        memberId: member.id,
        publicReference: `tcn_${suffix}_${label}`,
        amountBase: amount,
        amountDue: amount,
        dueAt: round.dueAt,
      },
    });
  };
  const balance = async (accountId: string) => {
    const entries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { accountId, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    return ledgerBalanceAtoms(entries);
  };
  const http = async (
    reference: string,
    direction: "initiate" | "settle",
    body: unknown,
    key: string | undefined,
    expected: number,
    user = actor,
  ) => {
    const response = await fetch(
      `${f.baseUrl}/v1/tontines/contributions/${reference}/${direction}`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${user.accessToken}`,
          "content-type": "application/json",
          ...(key === undefined ? {} : { "Idempotency-Key": key }),
        },
        body: JSON.stringify(body),
      },
    );
    const payload: unknown = await response.json();
    assert.equal(response.status, expected, JSON.stringify(payload));
    return payload;
  };
  const effects = async (reference: string, roundId: string) => ({
    postings: await prisma.ledgerTransaction.count({
      where: { type: "TONTINE_CONTRIBUTION", businessReference: reference },
    }),
    receipts: await prisma.financialDocument.count({
      where: { sourceSnapshot: { path: ["contributionReference"], equals: reference } },
    }),
    notifications: await prisma.notification.count({
      where: { type: "tontine.contribution.confirmed", businessReference: reference },
    }),
    audits: await prisma.tontineAudit.count({
      where: {
        tontineId: group.id,
        action: "tontine.contribution.confirm",
        details: { path: ["contributionReference"], equals: reference },
      },
    }),
    gross: (await prisma.tontineRound.findUniqueOrThrow({ where: { id: roundId } }))
      .confirmedGrossAmount,
  });
  const assertBalanced = async (reference: string) => {
    const posting = await prisma.ledgerTransaction.findFirstOrThrow({
      where: { type: "TONTINE_CONTRIBUTION", businessReference: reference },
    });
    const entries = await prisma.ledgerEntry.groupBy({
      by: ["direction"],
      where: { transactionId: posting.id, status: "POSTED" },
      _sum: ledgerBalanceSum,
    });
    assert.equal(entries.length, 2);
    assert.equal(ledgerBalanceAtoms(entries), 0n);
  };
  const first = await make("first");
  const key = `pilot-tcn-${suffix}`;
  const command = { sourceWalletId: wallet.id, idempotencyKey: key };
  const before = await balance(wallet.ledgerAccountId);
  // Nonzero fees prove settlement uses the frozen initiation snapshot.
  const pricing = await prisma.payPricingRule.findFirstOrThrow({
    where: { operatingContextId: f.operatingId, status: "ACTIVE" },
  });
  await prisma.payPricingRule.update({ where: { id: pricing.id }, data: { fixedFeeAmount: 2n } });
  try {
    await http(first.publicReference, "initiate", command, undefined, 400);
    await http(first.publicReference, "initiate", command, "other-key", 409);
    const initiated = await http(first.publicReference, "initiate", command, key, 201);
    for (let replay = 0; replay < 5; replay++)
      assert.deepEqual(await http(first.publicReference, "initiate", command, key, 201), initiated);
    assert.equal(await balance(wallet.ledgerAccountId), before);
    await http(
      first.publicReference,
      "initiate",
      { ...command, sourceWalletId: randomUUID() },
      key,
      409,
    );
    await http(first.publicReference, "initiate", command, key, 401, other);
    const second = await make("scope");
    await http(second.publicReference, "initiate", command, key, 409);
    assert.equal(
      (await prisma.tontineContribution.findUniqueOrThrow({ where: { id: second.id } })).status,
      "EXPECTED",
    );
    await prisma.payPricingRule.update({ where: { id: pricing.id }, data: { fixedFeeAmount: 3n } });
    await http(first.publicReference, "settle", {}, undefined, 400);
    await http(first.publicReference, "settle", { amount: "1" }, key, 400);
    const settled = await http(first.publicReference, "settle", {}, key, 201);
    for (let replay = 0; replay < 5; replay++)
      assert.deepEqual(await http(first.publicReference, "settle", {}, key, 201), settled);
    assert.equal(await balance(wallet.ledgerAccountId), before - 12n * EXACT_LEDGER_SCALE);
    assert.deepEqual(await effects(first.publicReference, first.roundId), {
      postings: 1,
      receipts: 1,
      notifications: 1,
      audits: 1,
      gross: 10n,
    });
    await assertBalanced(first.publicReference);
    // Initiation replay remains its original response; current state is read separately.
    assert.deepEqual(await http(first.publicReference, "initiate", command, key, 201), initiated);
    assert.equal(
      (await prisma.tontineContribution.findUniqueOrThrow({ where: { id: first.id } })).status,
      "CONFIRMED",
    );
    await http(second.publicReference, "settle", {}, key, 409);
    await http(first.publicReference, "settle", {}, key, 401, other);
    await prisma.tontineMember.update({ where: { id: member.id }, data: { status: "REMOVED" } });
    try {
      await http(first.publicReference, "initiate", command, key, 401);
      await http(first.publicReference, "settle", {}, key, 401);
    } finally {
      await prisma.tontineMember.update({ where: { id: member.id }, data: { status: "ACTIVE" } });
    }
  } finally {
    await prisma.payPricingRule.update({
      where: { id: pricing.id },
      data: { fixedFeeAmount: pricing.fixedFeeAmount },
    });
  }

  // Fail exactly when the registry would persist the response, after business writes.
  const interrupted = await make("failure");
  for (const direction of ["initiate", "settle"] as const) {
    const failureKey = `pilot-tcn-fail-${direction}-${suffix}`;
    const hash = createHash("sha256").update(failureKey).digest("hex");
    const fn = `pilot_tcn_${direction}_${suffix}`;
    const trigger = `pilot_tcn_trigger_${direction}_${suffix}`;
    const beforeWallet = await balance(wallet.ledgerAccountId);
    const beforeCollection = await balance(collection.id);
    const beforeEffects = await effects(interrupted.publicReference, interrupted.roundId);
    const input = { sourceWalletId: wallet.id, idempotencyKey: failureKey };
    const execute = () =>
      direction === "initiate"
        ? service.initiateContributionIdempotent(
            actor.userId,
            interrupted.publicReference,
            input,
            failureKey,
          )
        : service.settleContributionIdempotent(
            actor.userId,
            interrupted.publicReference,
            failureKey,
          );
    await prisma.$executeRawUnsafe(`CREATE FUNCTION ${fn}() RETURNS trigger AS $$ BEGIN
      IF NEW.key_hash = '${hash}' AND NEW.state = 'COMPLETED' THEN
        RAISE EXCEPTION 'pilot injected contribution response failure';
      END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`);
    try {
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER ${trigger} BEFORE UPDATE ON financial_idempotency_records FOR EACH ROW EXECUTE FUNCTION ${fn}()`,
      );
      try {
        await assert.rejects(execute());
        const row = await prisma.tontineContribution.findUniqueOrThrow({
          where: { id: interrupted.id },
        });
        assert.equal(row.status, direction === "initiate" ? "EXPECTED" : "INITIATED");
        if (direction === "initiate") assert.equal(row.idempotencyKey, null);
        assert.equal(await balance(wallet.ledgerAccountId), beforeWallet);
        assert.equal(await balance(collection.id), beforeCollection);
        assert.deepEqual(
          await effects(interrupted.publicReference, interrupted.roundId),
          beforeEffects,
        );
        const records = await prisma.$queryRaw<
          { count: number }[]
        >`SELECT COUNT(*)::int AS count FROM financial_idempotency_records WHERE user_id = ${actor.userId}::uuid AND key_hash = ${hash}`;
        assert.equal(records[0]?.count, 0);
      } finally {
        await prisma.$executeRawUnsafe(
          `DROP TRIGGER IF EXISTS ${trigger} ON financial_idempotency_records`,
        );
      }
    } finally {
      await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${fn}()`);
    }
    const recovered = await execute();
    for (let replay = 0; replay < 5; replay++) assert.deepEqual(await execute(), recovered);
  }
  assert.deepEqual(await effects(interrupted.publicReference, interrupted.roundId), {
    postings: 1,
    receipts: 1,
    notifications: 1,
    audits: 1,
    gross: 10n,
  });
  await assertBalanced(interrupted.publicReference);

  const race = await make("race");
  const initiationKeys = Array.from(
    { length: 100 },
    (_, index) => `pilot-tcn-race-${suffix}-${index}`,
  );
  const initiations = await Promise.allSettled(
    initiationKeys.map((idempotencyKey) =>
      service.initiateContributionIdempotent(
        actor.userId,
        race.publicReference,
        { sourceWalletId: wallet.id, idempotencyKey },
        idempotencyKey,
      ),
    ),
  );
  assert.equal(initiations.filter((result) => result.status === "fulfilled").length, 1);
  for (const result of initiations)
    if (result.status === "rejected")
      assert.ok(result.reason instanceof ConflictException, String(result.reason));
  assert.equal(
    await prisma.tontineAudit.count({
      where: {
        tontineId: group.id,
        action: "tontine.contribution.initiate",
        details: { path: ["contributionReference"], equals: race.publicReference },
      },
    }),
    1,
  );
  const raceKey = `pilot-tcn-settle-race-${suffix}`;
  const beforeRace = await balance(wallet.ledgerAccountId);
  const settlements = await Promise.all(
    Array.from({ length: 100 }, () =>
      service.settleContributionIdempotent(actor.userId, race.publicReference, raceKey),
    ),
  );
  for (const result of settlements) assert.deepEqual(result, settlements[0]);
  assert.equal(await balance(wallet.ledgerAccountId), beforeRace - 10n * EXACT_LEDGER_SCALE);
  assert.deepEqual(await effects(race.publicReference, race.roundId), {
    postings: 1,
    receipts: 1,
    notifications: 1,
    audits: 1,
    gross: 10n,
  });
  await assertBalanced(race.publicReference);

  // 100 different payable contributions each require the entire remaining balance.
  const available = await balance(wallet.ledgerAccountId);
  const amount = available / EXACT_LEDGER_SCALE;
  assert.ok(amount > 0n);
  const beforeCollection = await balance(collection.id);
  const rows = [];
  for (let index = 0; index < 100; index++) {
    const row = await make(`distinct${index}`, amount);
    const idempotencyKey = `pilot-tcn-prepare-${suffix}-${index}`;
    await service.initiateContributionIdempotent(
      actor.userId,
      row.publicReference,
      { sourceWalletId: wallet.id, idempotencyKey },
      idempotencyKey,
    );
    rows.push(row);
  }
  const results = await Promise.allSettled(
    rows.map((row, index) =>
      service.settleContributionIdempotent(
        actor.userId,
        row.publicReference,
        `pilot-tcn-pay-${suffix}-${index}`,
      ),
    ),
  );
  assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
  for (const result of results)
    if (result.status === "rejected")
      assert.ok(result.reason instanceof ConflictException, String(result.reason));
  const ids = rows.map((row) => row.id);
  assert.equal(
    await prisma.tontineContribution.count({ where: { id: { in: ids }, status: "CONFIRMED" } }),
    1,
  );
  assert.equal(
    await prisma.tontineContribution.count({
      where: { id: { in: ids }, status: "INITIATED", ledgerTransactionId: null },
    }),
    99,
  );
  assert.equal(await balance(wallet.ledgerAccountId), available - amount * EXACT_LEDGER_SCALE);
  assert.ok((await balance(wallet.ledgerAccountId)) >= 0n);
  assert.equal(await balance(collection.id), beforeCollection + amount * EXACT_LEDGER_SCALE);
  const winner = rows[results.findIndex((result) => result.status === "fulfilled")]!;
  assert.deepEqual(await effects(winner.publicReference, winner.roundId), {
    postings: 1,
    receipts: 1,
    notifications: 1,
    audits: 1,
    gross: amount,
  });
  await assertBalanced(winner.publicReference);
  const allRefs = rows.map((row) => row.publicReference);
  assert.equal(
    await prisma.ledgerTransaction.count({
      where: { type: "TONTINE_CONTRIBUTION", businessReference: { in: allRefs } },
    }),
    1,
  );
  assert.equal(
    await prisma.notification.count({
      where: { type: "tontine.contribution.confirmed", businessReference: { in: allRefs } },
    }),
    1,
  );
}
