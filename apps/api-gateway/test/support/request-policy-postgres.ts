import assert from "node:assert/strict";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../../src/generated/prisma/client.js";
import type { PrismaService } from "../../src/database/prisma.service.js";
import { NotificationService } from "../../src/notification/notification.service.js";
import { PaymentConversationService } from "../../src/payment-conversation/payment-conversation.service.js";
import { RequestExpiryPolicyService } from "../../src/transfer/request-expiry-policy.service.js";
import { TransferService } from "../../src/transfer/transfer.service.js";

const url = process.env.REQUEST_POLICY_TEST_URL;
if (!url || !new URL(url).searchParams.get("host")?.includes("mansa-tontine-pg-"))
  throw new Error("An isolated PostgreSQL socket is required");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
const database = prisma as unknown as PrismaService;
const policy = new RequestExpiryPolicyService(database);
const service = new TransferService(
  database,
  {} as never,
  new NotificationService(database),
  new PaymentConversationService(database),
  policy,
);
const DAY = 86_400_000;

async function member(name: string) {
  const user = await prisma.user.create({
    data: { email: `${name}@example.test`, countryCode: "ML", status: "ACTIVE" },
  });
  await prisma.userProfile.create({
    data: {
      userId: user.id,
      username: name,
      mansaIdentifier: `mansa-${name}`,
      firstName: name,
      lastName: "Test",
    },
  });
  await prisma.kycProfile.create({
    data: { userId: user.id, countryCode: "ML", status: "APPROVED" },
  });
  return user;
}

try {
  const owner = await member("expiry-owner");
  const recipient = await member("expiry-payer");
  const outsider = await member("expiry-outsider");
  const current = await policy.read();
  const configured = await policy.update(
    {
      version: current.version,
      requestDays: 11,
      shareDays: 13,
      reminderLimit: 0,
      reminderCooldownHours: 2,
      reason: "Qualification PostgreSQL initiale",
    },
    owner.id,
  );
  const input = {
    totalAmount: "1000",
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    participants: [{ participantRef: "expiry-payer", amount: "500" }],
    clientRequestKey: `esh_${"1".repeat(32)}`,
  };
  const before = Date.now();
  const first = await service.createExpenseShare(input, owner.id);
  assert.ok(first.collectionExpiresAt && first.collectionExpiresAt.getTime() >= before + 13 * DAY);
  const [part] = first.participants;
  assert.ok(part?.paymentRequestPublicReference);
  const firstRequest = await prisma.clientPaymentRequest.findUniqueOrThrow({
    where: { publicReference: part.paymentRequestPublicReference },
  });
  assert.deepEqual(firstRequest.expiresAt, first.collectionExpiresAt);
  const firstNotice = await prisma.notification.findFirstOrThrow({
    where: {
      recipientUserId: recipient.id,
      businessReference: first.publicReference,
      type: "client.expense_share.received",
    },
  });
  assert.deepEqual(firstNotice.expiresAt, first.collectionExpiresAt);
  assert.deepEqual(await service.listExpenseShareActivity(outsider.id, first.publicReference), []);
  await assert.rejects(
    service.remindExpenseShareParticipant(first.publicReference, part.id, owner.id),
    /disabled/u,
  );

  const ordinaryInput = {
    currencyCode: "XOF",
    countryCode: "ML",
    environment: "SANDBOX",
    amount: "200",
    idempotencyKey: "expiry-qualification-ordinary",
  };
  const ordinary = await service.createClientPaymentRequest(ordinaryInput, owner.id);
  assert.ok(ordinary.expiresAt.getTime() >= before + 11 * DAY);
  await policy.update(
    {
      version: configured.version,
      requestDays: 5,
      shareDays: 6,
      reminderLimit: 1,
      reminderCooldownHours: 2,
      reason: "Qualification après changement",
    },
    owner.id,
  );
  const secondBefore = Date.now();
  const next = await service.createExpenseShare(
    { ...input, clientRequestKey: `esh_${"2".repeat(32)}` },
    owner.id,
  );
  assert.ok(
    next.collectionExpiresAt && next.collectionExpiresAt.getTime() >= secondBefore + 6 * DAY,
  );
  const secondOrdinary = await service.createClientPaymentRequest(
    { ...ordinaryInput, idempotencyKey: "expiry-qualification-ordinary-second" },
    owner.id,
  );
  assert.ok(secondOrdinary.expiresAt.getTime() >= secondBefore + 5 * DAY);
  assert.ok(secondOrdinary.expiresAt < ordinary.expiresAt);
  assert.ok(next.collectionExpiresAt < first.collectionExpiresAt);
  assert.deepEqual(
    (await service.createExpenseShare(input, owner.id)).collectionExpiresAt,
    first.collectionExpiresAt,
  );
  assert.deepEqual(
    (await service.createClientPaymentRequest(ordinaryInput, owner.id)).expiresAt,
    ordinary.expiresAt,
  );

  const races = await Promise.allSettled([
    service.remindExpenseShareParticipant(first.publicReference, part.id, owner.id),
    service.remindExpenseShareParticipant(first.publicReference, part.id, owner.id),
  ]);
  assert.equal(races.filter((entry) => entry.status === "fulfilled").length, 1);
  assert.equal(
    await prisma.notification.count({
      where: {
        recipientUserId: recipient.id,
        type: "client.expense_share.reminder",
        businessReference: first.publicReference,
      },
    }),
    1,
  );
  assert.equal(
    await prisma.accessAudit.count({
      where: { actorUserId: owner.id, action: "transfer.request-expiry.update" },
    }),
    2,
  );

  await service.declineClientPaymentRequest(firstRequest.publicReference, recipient.id);
  const [closed] = await service.listExpenseShareActivity(recipient.id, first.publicReference);
  assert.equal(closed?.status, "DECLINED");
  assert.equal(closed.requestReference, undefined);
  assert.deepEqual(closed.expiresAt, first.collectionExpiresAt);
  assert.equal(
    await prisma.notification.count({
      where: {
        recipientUserId: owner.id,
        type: "client.expense_share.declined",
        businessReference: first.publicReference,
      },
    }),
    1,
  );
  const direct = await service.createClientPaymentRequest(
    {
      ...ordinaryInput,
      recipientHandle: "expiry-payer",
      idempotencyKey: "expiry-qualification-notification",
    },
    owner.id,
  );
  await service.declineClientPaymentRequest(direct.publicReference, recipient.id);
  const notice = await prisma.notification.findFirstOrThrow({
    where: {
      recipientUserId: owner.id,
      type: "client.payment_request.declined",
      businessReference: direct.publicReference,
    },
  });
  assert.equal(notice.sensitivity, "PRIVATE");
  assert.equal(
    (await service.listClientPaymentRequests(owner.id, direct.publicReference))[0]?.status,
    "DECLINED",
  );
  assert.deepEqual(
    await service.listClientPaymentRequests(outsider.id, direct.publicReference),
    [],
  );
  const uneven = await service.createExpenseShare(
    {
      ...input,
      clientRequestKey: `esh_${"d".repeat(32)}`,
      participants: [
        { participantRef: "expiry-payer", amount: "650" },
        { participantRef: "invité test", amount: "350", externalGuest: true },
      ],
    },
    owner.id,
  );
  const guest = uneven.participants.find((part) => part.userId === null);
  assert.ok(guest);
  assert.equal(guest.amount, 350n);
  assert.equal(guest.paymentRequestPublicReference, null);
  assert.equal(
    (await service.listExpenseShareActivity(owner.id, uneven.publicReference)).length,
    2,
  );
  assert.equal(
    (await service.listExpenseShareActivity(recipient.id, uneven.publicReference)).length,
    1,
  );
} finally {
  await prisma.$disconnect();
}
