import assert from "node:assert/strict";
import test from "node:test";
import { TontineInvitationProcessor } from "../src/tontine/tontine-invitation.processor.js";

void test("expired pending invitations retire the invitation-only membership and record an audit", async () => {
  const calls: { target: string; value: unknown }[] = [];
  const database = {
    tontineInvitation: {
      updateMany: (value: unknown) => {
        calls.push({ target: "invitation", value });
        return Promise.resolve({ count: 1 });
      },
    },
    tontineMember: {
      updateMany: (value: unknown) => {
        calls.push({ target: "member", value });
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      create: (value: unknown) => {
        calls.push({ target: "audit", value });
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    tontineInvitation: {
      findMany: () =>
        Promise.resolve([
          {
            id: "invitation-id",
            tontineId: "tontine-id",
            recipientUserId: "recipient-id",
            publicReference: "tni_reference",
          },
        ]),
    },
    $transaction: async (callback: (client: typeof database) => Promise<void>) =>
      callback(database),
  };
  const processor = new TontineInvitationProcessor(prisma as never);

  await processor.expirePendingInvitations();

  assert.deepEqual(
    calls.map((call) => call.target),
    ["invitation", "member", "audit"],
  );
  assert.deepEqual(calls[1]?.value, {
    where: { tontineId: "tontine-id", userId: "recipient-id", status: "INVITED" },
    data: { status: "REMOVED" },
  });
  assert.deepEqual(calls[2]?.value, {
    data: {
      tontineId: "tontine-id",
      action: "tontine.invitation.expired",
      details: { invitationReference: "tni_reference" },
    },
  });
});

void test("a concurrently processed invitation cannot remove a member or produce a duplicate expiry audit", async () => {
  const calls: string[] = [];
  const database = {
    tontineInvitation: {
      updateMany: () => {
        calls.push("invitation");
        return Promise.resolve({ count: 0 });
      },
    },
    tontineMember: {
      updateMany: () => {
        calls.push("member");
        return Promise.resolve({ count: 1 });
      },
    },
    tontineAudit: {
      create: () => {
        calls.push("audit");
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    tontineInvitation: {
      findMany: () =>
        Promise.resolve([
          {
            id: "invitation-id",
            tontineId: "tontine-id",
            recipientUserId: "recipient-id",
            publicReference: "tni_reference",
          },
        ]),
    },
    $transaction: async (callback: (client: typeof database) => Promise<void>) =>
      callback(database),
  };
  const processor = new TontineInvitationProcessor(prisma as never);

  await processor.expirePendingInvitations();

  assert.deepEqual(calls, ["invitation"]);
});
