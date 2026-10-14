import assert from "node:assert/strict";
import type { Fixture } from "./tontine-reduced-http.js";

interface DeferredFixture {
  root: string;
  query: string;
  context: { countryCode: string; environment: string };
  decisionRef: string;
  planHash: string;
  votesPath: string;
  vote: { countryCode: string; environment: string; choice: string; expectedSnapshotHash: string };
  maker: { token: string };
  checker: { token: string };
  refundExecutor: { token: string };
  roundId: string;
  groupId: string;
  collectionId: string;
  historical: unknown;
}
function field(row: Record<string, unknown>, key: string) {
  const value = row[key];
  assert.ok(typeof value === "string");
  return value;
}

/** Real authenticated requests, full migrations and Ledger; no guard or SQL-trigger overrides. */
export async function exerciseDeferredApplicationHttp(f: Fixture, d: DeferredFixture) {
  const { prisma, ledger, request } = f;
  const executor = await f.actor("deferred_executor", ["tontine.round.replan.apply"]);
  const noMfa = await f.actor("deferred_password", ["tontine.round.replan.apply"], false);
  const preparePath = `${d.root}/refund-replans/${d.decisionRef}/deferred-application`;
  const prepareIntent = {
    ...d.context,
    expectedSnapshotHash: d.planHash,
    note: "Prepare collectively approved deferred date",
  };
  const source = await prisma.tontineRound.findUniqueOrThrow({ where: { id: d.roundId } });
  const contributions = await prisma.tontineContribution.findMany({
    where: { tontineId: d.groupId },
    orderBy: { id: "asc" },
  });
  const rounds = await prisma.tontineRound.findMany({
    where: { tontineId: d.groupId, id: { not: d.roundId } },
    orderBy: { id: "asc" },
  });
  const ledgerBefore = await prisma.ledgerTransaction.findMany({
    orderBy: { id: "asc" },
    include: { entries: { orderBy: { id: "asc" } } },
  });
  const balances = await Promise.all(
    [d.collectionId, f.walletA.ledgerAccountId, f.walletB.ledgerAccountId].map(
      async (id) => (await ledger.getBalance(id)).balance,
    ),
  );
  await request(preparePath, d.maker.token, 409, prepareIntent);
  assert.equal(
    await prisma.tontineDeferredRoundApplication.count({ where: { roundId: d.roundId } }),
    0,
  );
  const accepted = await request(d.votesPath, f.member.token, 201, d.vote);
  assert.equal(accepted.payload.status, "APPROVED");
  const prepared = await request(preparePath, d.maker.token, 201, prepareIntent);
  const reference = field(prepared.payload, "publicReference");
  assert.match(reference, /^tnda_/);
  const hash = field(prepared.payload, "snapshotHash");
  const newDueAt = field(prepared.payload, "newDueAt");
  const dossier = `${d.root}/deferred-applications/${reference}`;
  assert.equal(prepared.payload.moneyMoved, false);
  assert.equal(prepared.payload.previousDueAt, source.dueAt.toISOString());
  assert.ok(source.graceEndsAt);
  assert.equal(
    prepared.payload.newGraceEndsAt,
    new Date(
      Date.parse(newDueAt) + source.graceEndsAt.getTime() - source.dueAt.getTime(),
    ).toISOString(),
  );
  assert.equal(
    (await request(preparePath, d.maker.token, 201, prepareIntent)).payload.publicReference,
    reference,
  );
  const lookup = await request(preparePath + d.query, d.maker.token, 200);
  assert.equal(lookup.payload.publicReference, reference);
  assert.equal(lookup.response.headers.get("cache-control"), "private, no-store");
  const review = {
    ...d.context,
    expectedSnapshotHash: hash,
    approve: true,
    note: "Fresh independent date review",
  };
  const intent = {
    ...d.context,
    expectedSnapshotHash: hash,
    note: "Apply reviewed date without payment",
  };
  await request(dossier + "/apply", executor.token, 409, intent);
  await request(dossier + "/fraud-review", f.fraud.token, 409, review);
  await request(dossier + "/compliance-review", d.maker.token, 401, review);
  await request(dossier + "/compliance-review", d.checker.token, 409, {
    ...review,
    expectedSnapshotHash: "f".repeat(64),
  });
  await request(dossier + "/compliance-review", d.checker.token, 201, review);
  await request(dossier + "/fraud-review", f.fraud.token, 201, review);
  await request(dossier + "/apply", noMfa.token, 403, intent);
  await request(dossier + "/apply", d.refundExecutor.token, 403, intent);
  await request(dossier + "/apply", executor.token, 400, { ...intent, amount: "1" });
  await request(dossier + "/apply", executor.token, 409, {
    ...intent,
    expectedSnapshotHash: "f".repeat(64),
  });
  await request(
    dossier + "/execution?" + new URLSearchParams({ ...d.context, countryCode: "FR" }).toString(),
    executor.token,
    401,
  );
  const before = await request(dossier + "/execution" + d.query, executor.token, 200);
  assert.equal(before.payload.status, "APPROVED");
  const [applied, concurrent] = await Promise.all([
    request(dossier + "/apply", executor.token, 201, intent),
    request(dossier + "/apply", executor.token, 201, intent),
  ]);
  assert.deepEqual(concurrent.payload, applied.payload);
  assert.equal(applied.payload.status, "APPLIED");
  assert.equal(applied.payload.moneyMoved, false);
  assert.equal(applied.payload.payoutStillBlocked, true);
  assert.deepEqual(
    (await request(dossier + "/apply", executor.token, 201, intent)).payload,
    applied.payload,
  );
  assert.deepEqual(
    (await request(preparePath, d.maker.token, 201, prepareIntent)).payload,
    applied.payload,
  );
  assert.deepEqual(
    (await request(preparePath + d.query, d.maker.token, 200)).payload,
    applied.payload,
  );
  const changed = await prisma.tontineRound.findUniqueOrThrow({ where: { id: d.roundId } });
  assert.equal(changed.dueAt.toISOString(), newDueAt);
  assert.equal(changed.graceEndsAt?.toISOString(), applied.payload.newGraceEndsAt);
  assert.equal(changed.payoutStatus, "BLOCKED");
  assert.deepEqual(
    {
      ...changed,
      dueAt: source.dueAt,
      graceEndsAt: source.graceEndsAt,
      payoutStatus: source.payoutStatus,
      updatedAt: source.updatedAt,
    },
    source,
  );
  assert.equal(
    (await prisma.tontineDecision.findUniqueOrThrow({ where: { publicReference: d.decisionRef } }))
      .status,
    "EXECUTED",
  );
  assert.deepEqual(
    await prisma.tontineContribution.findMany({
      where: { tontineId: d.groupId },
      orderBy: { id: "asc" },
    }),
    contributions,
  );
  assert.deepEqual(
    await prisma.tontineRound.findMany({
      where: { tontineId: d.groupId, id: { not: d.roundId } },
      orderBy: { id: "asc" },
    }),
    rounds,
  );
  assert.deepEqual(
    await prisma.tontinePayout.findUniqueOrThrow({ where: { roundId: d.roundId } }),
    d.historical,
  );
  assert.deepEqual(
    await prisma.ledgerTransaction.findMany({
      orderBy: { id: "asc" },
      include: { entries: { orderBy: { id: "asc" } } },
    }),
    ledgerBefore,
  );
  assert.deepEqual(
    await Promise.all(
      [d.collectionId, f.walletA.ledgerAccountId, f.walletB.ledgerAccountId].map(
        async (id) => (await ledger.getBalance(id)).balance,
      ),
    ),
    balances,
  );
  assert.equal(
    await prisma.tontineDeferredRoundApplication.count({ where: { roundId: d.roundId } }),
    1,
  );
  assert.equal(
    await prisma.tontineAudit.count({
      where: { tontineId: d.groupId, action: "tontine.deferred_round.applied" },
    }),
    1,
  );
  const notices = await prisma.notification.findMany({
    where: { type: "tontine.round.deferred", correlationId: reference },
  });
  assert.deepEqual(
    notices.map((notice) => notice.recipientUserId).sort(),
    [f.creator.user.id, f.member.user.id].sort(),
  );
  assert.ok(notices.every((notice) => notice.sensitivity === "PRIVATE"));
  await request(d.root + "/rounds/1/payout-execute", f.creator.token, 409, {});
}
