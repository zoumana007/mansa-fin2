import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { ConflictException, NotFoundException } from "@nestjs/common";
import type { PrismaService } from "../../src/database/prisma.service.js";
import type { TransferService } from "../../src/transfer/transfer.service.js";
import { isSerializationConflict } from "../../src/database/serialization-retry.js";

interface Actor {
  userId: string;
  accessToken: string;
}
interface Fixture {
  prisma: PrismaService;
  service: TransferService;
  baseUrl: string;
  owner: Actor;
  recipient: Actor;
  suffix: string;
}

export async function exerciseExpenseCollectionIdempotency(f: Fixture) {
  const { prisma, service, owner, recipient, suffix } = f;
  const context = { currencyCode: "XOF", countryCode: "ML", environment: "test" };
  const profiles = await Promise.all(
    [owner, recipient].map((actor) =>
      prisma.userProfile.findUniqueOrThrow({ where: { userId: actor.userId } }),
    ),
  );
  const handle = (index: number) => {
    const value = profiles[index]?.username ?? profiles[index]?.mansaIdentifier;
    assert.ok(value);
    return value;
  };
  const money = async () => ({
    postings: await prisma.ledgerTransaction.count(),
    entries: await prisma.ledgerEntry.count(),
    payments: await prisma.payment.count(),
  });
  const initialMoney = await money();
  const make = async (label: string, amount = 10n, reverse = false, guest = false) => {
    const created = await prisma.expenseShare.create({
      data: {
        ...context,
        publicReference: `exp_${randomUUID().replaceAll("-", "")}`,
        creatorUserId: reverse ? recipient.userId : owner.userId,
        totalAmount: amount,
        description: `P2 ${label}`,
        collectionExpiresAt: new Date(Date.now() + 86_400_000),
        participants: {
          create: {
            participantRef: guest ? "guest" : handle(reverse ? 0 : 1),
            userId: guest ? null : reverse ? owner.userId : recipient.userId,
            amount,
          },
        },
      },
      include: { participants: true },
    });
    const participant = created.participants[0];
    assert.ok(participant);
    return { share: created, participant };
  };
  type Item = Awaited<ReturnType<typeof make>>;
  const http = async (
    item: Item,
    key: string | undefined,
    expected: number,
    actor = owner,
    body: unknown = {},
  ) => {
    const response = await fetch(
      `${f.baseUrl}/v1/transfers/expense-shares/${item.share.publicReference}/send/${item.participant.id}`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${actor.accessToken}`,
          "content-type": "application/json",
          ...(key === undefined ? {} : { "Idempotency-Key": key }),
        },
        body: JSON.stringify(body),
      },
    );
    const payload: unknown = await response.json();
    assert.equal(response.status, expected, JSON.stringify(payload));
    assert.ok(payload !== null && typeof payload === "object" && !Array.isArray(payload));
    return payload as Record<string, unknown>;
  };
  const effects = async (item: Item) => ({
    request: await prisma.clientPaymentRequest.count({
      where: { requesterUserId: item.share.creatorUserId, reference: item.share.publicReference },
    }),
    audit: await prisma.clientPaymentRequestAudit.count({
      where: {
        action: "client.payment_request.create",
        clientPaymentRequest: { reference: item.share.publicReference },
      },
    }),
    notification: await prisma.notification.count({
      where: {
        type: "client.expense_share.received",
        businessReference: item.share.publicReference,
      },
    }),
  });
  const assertLinked = async (item: Item) => {
    const part = await prisma.expenseShareParticipant.findUniqueOrThrow({
      where: { id: item.participant.id },
    });
    assert.ok(part.paymentRequestPublicReference);
    const request = await prisma.clientPaymentRequest.findUniqueOrThrow({
      where: { publicReference: part.paymentRequestPublicReference },
    });
    assert.equal(request.requesterUserId, item.share.creatorUserId);
    assert.equal(request.recipientUserId, item.participant.userId);
    assert.equal(request.amount, item.participant.amount);
    assert.equal(request.reference, item.share.publicReference);
    assert.equal(request.currencyCode, item.share.currencyCode);
    assert.deepEqual(await effects(item), { request: 1, audit: 1, notification: 1 });
    return request;
  };
  const first = await make("exact", 9007199254740993n);
  const key = `pilot-expense-${suffix}`;
  await http(first, undefined, 400);
  await http(first, key, 400, owner, { amount: "1" });
  await http(first, key, 404, recipient);
  const sent = await http(first, key, 201);
  for (let replay = 0; replay < 5; replay++) assert.deepEqual(await http(first, key, 201), sent);
  const request = await assertLinked(first);
  assert.equal(request.amount?.toString(), "9007199254740993");
  assert.equal(sent.paymentRequestPublicReference, request.publicReference);
  await http(first, key, 404, recipient);
  const another = await make("scope");
  await http(another, key, 409);
  assert.deepEqual(await effects(another), { request: 0, audit: 0, notification: 0 });
  const reverse = await make("reverse", 10n, true);
  const reverseSent = await http(reverse, key, 201, recipient);
  assert.notEqual(reverseSent.paymentRequestPublicReference, sent.paymentRequestPublicReference);
  await assertLinked(reverse);
  await http({ ...first, participant: another.participant }, key + "-wrong-part", 404);
  const guest = await make("guest", 10n, false, true);
  await http(guest, key + "-guest", 409);
  assert.deepEqual(await effects(guest), { request: 0, audit: 0, notification: 0 });

  // Adopt a collection created through the old path without duplicate notification.
  const legacy = await make("legacy");
  const original = await service.sendExpenseShareParticipantRequest(
    legacy.share.publicReference,
    legacy.participant.id,
    owner.userId,
  );
  const adopted = await http(legacy, key + "-legacy", 201);
  assert.equal(adopted.paymentRequestPublicReference, original.paymentRequestPublicReference);
  await assertLinked(legacy);
  // A copied/foreign link must never be treated as proof of this participant's request.
  const wrong = await make("wrong-link");
  const foreign = await prisma.clientPaymentRequest.create({
    data: {
      ...context,
      publicReference: `cpr_${randomUUID().replaceAll("-", "")}`,
      requesterUserId: recipient.userId,
      recipientUserId: owner.userId,
      amount: 10n,
      expiresAt: new Date(Date.now() + 86_400_000),
      idempotencyKey: key + "-foreign",
      requestHash: "a".repeat(64),
    },
  });
  await prisma.expenseShareParticipant.update({
    where: { id: wrong.participant.id },
    data: { paymentRequestPublicReference: foreign.publicReference },
  });
  await http(wrong, key + "-wrong-link", 409);
  assert.deepEqual(await effects(wrong), { request: 0, audit: 0, notification: 0 });

  const interrupted = await make("failure");
  const failureKey = key + "-failure";
  const hash = createHash("sha256").update(failureKey).digest("hex");
  const fn = `pilot_expense_${suffix}`;
  const trigger = `pilot_expense_trigger_${suffix}`;
  await prisma.$executeRawUnsafe(`CREATE FUNCTION ${fn}() RETURNS trigger AS $$ BEGIN
    IF NEW.key_hash = '${hash}' AND NEW.state = 'COMPLETED' THEN RAISE EXCEPTION 'pilot injected expense collection response failure'; END IF;
    RETURN NEW; END; $$ LANGUAGE plpgsql`);
  try {
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER ${trigger} BEFORE UPDATE ON financial_idempotency_records FOR EACH ROW EXECUTE FUNCTION ${fn}()`,
    );
    try {
      await assert.rejects(
        service.sendExpenseShareParticipantRequestIdempotent(
          interrupted.share.publicReference,
          interrupted.participant.id,
          owner.userId,
          failureKey,
        ),
      );
      assert.deepEqual(await effects(interrupted), { request: 0, audit: 0, notification: 0 });
      assert.equal(
        (
          await prisma.expenseShareParticipant.findUniqueOrThrow({
            where: { id: interrupted.participant.id },
          })
        ).paymentRequestPublicReference,
        null,
      );
      const reservations = await prisma.$queryRaw<
        { count: number }[]
      >`SELECT COUNT(*)::int AS count FROM financial_idempotency_records WHERE user_id = ${owner.userId}::uuid AND key_hash = ${hash}`;
      assert.equal(reservations[0]?.count, 0);
    } finally {
      await prisma.$executeRawUnsafe(
        `DROP TRIGGER IF EXISTS ${trigger} ON financial_idempotency_records`,
      );
    }
  } finally {
    await prisma.$executeRawUnsafe(`DROP FUNCTION IF EXISTS ${fn}()`);
  }
  const recovered = await http(interrupted, failureKey, 201);
  for (let replay = 0; replay < 5; replay++)
    assert.deepEqual(await http(interrupted, failureKey, 201), recovered);
  await assertLinked(interrupted);

  const raced = await make("race");
  const raceKeys = Array.from({ length: 100 }, (_, index) => key + `-race-${index}`);
  const results = await Promise.allSettled(
    raceKeys.map((replayKey) =>
      service.sendExpenseShareParticipantRequestIdempotent(
        raced.share.publicReference,
        raced.participant.id,
        owner.userId,
        replayKey,
      ),
    ),
  );
  assert.ok(results.some((result) => result.status === "fulfilled"));
  for (const result of results)
    if (result.status === "rejected")
      assert.ok(result.reason instanceof ConflictException, String(result.reason));
  const linked = await assertLinked(raced);
  const winnerIndex = results.findIndex((result) => result.status === "fulfilled");
  const winner = results[winnerIndex]!;
  const replays = await Promise.all(
    Array.from({ length: 100 }, () =>
      service.sendExpenseShareParticipantRequestIdempotent(
        raced.share.publicReference,
        raced.participant.id,
        owner.userId,
        raceKeys[winnerIndex],
      ),
    ),
  );
  for (const replay of replays)
    if (winner.status === "fulfilled") assert.deepEqual(replay, winner.value);
  assert.equal(linked.amount, 10n);
  for (const result of results)
    if (result.status === "fulfilled")
      assert.deepEqual(result.value, winner.status === "fulfilled" ? winner.value : null);
  await assertLinked(raced);

  // Closing/cancelling writes the same parent row as issuance; no active request may survive.
  for (const status of ["CLOSED", "CANCELLED"] as const) {
    const item = await make(status);
    const raceKey = key + "-" + status;
    const [sendResult, finalization] = await Promise.allSettled([
      service.sendExpenseShareParticipantRequestIdempotent(
        item.share.publicReference,
        item.participant.id,
        owner.userId,
        raceKey,
      ),
      service.transitionExpenseShare(item.share.publicReference, owner.userId, status),
    ]);
    if (finalization.status === "rejected") {
      assert.ok(
        isSerializationConflict(finalization.reason) ||
          finalization.reason instanceof ConflictException,
        String(finalization.reason),
      );
      await service.transitionExpenseShare(item.share.publicReference, owner.userId, status);
    }
    if (sendResult.status === "rejected")
      assert.ok(
        sendResult.reason instanceof ConflictException ||
          sendResult.reason instanceof NotFoundException,
        String(sendResult.reason),
      );
    assert.equal(
      (await prisma.expenseShare.findUniqueOrThrow({ where: { id: item.share.id } })).status,
      status,
    );
    assert.equal(
      (
        await prisma.expenseShareParticipant.findUniqueOrThrow({
          where: { id: item.participant.id },
        })
      ).status,
      "CANCELLED",
    );
    assert.equal(
      await prisma.clientPaymentRequest.count({
        where: { reference: item.share.publicReference, status: "ACTIVE" },
      }),
      0,
    );
    await http(item, raceKey, 404);
  }
  assert.deepEqual(await money(), initialMoney);
}
