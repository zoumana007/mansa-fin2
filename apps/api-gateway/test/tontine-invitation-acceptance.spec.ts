import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("an expired invitation is immediately retired with its invitation-only membership", async () => {
  const calls: string[] = [];
  const database = {
    tontineInvitation: {
      updateMany: () => {
        calls.push("invitation");
        return Promise.resolve({ count: 1 });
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
      findFirst: () =>
        Promise.resolve({
          id: "invitation-id",
          tontineId: "tontine-id",
          status: "PENDING",
          expiresAt: new Date(0),
        }),
    },
    $transaction: async (callback: (client: typeof database) => Promise<void>) =>
      callback(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await assert.rejects(
    service.acceptInvitation("member-id", "tni_reference"),
    /Invitation has expired/,
  );

  assert.deepEqual(calls, ["invitation", "member", "audit"]);
});

void test("removed and merely invited members cannot access tontine disputes", async () => {
  let membershipQuery: unknown;
  const prisma = {
    tontineMember: {
      findFirst: (value: unknown) => {
        membershipQuery = value;
        return Promise.resolve(null);
      },
    },
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await assert.rejects(
    service.listDisputes("member-id", "tnt_reference"),
    /Tontine dispute list is unavailable/,
  );

  assert.deepEqual(membershipQuery, {
    where: {
      userId: "member-id",
      status: { notIn: ["INVITED", "REMOVED"] },
      tontine: { publicReference: "tnt_reference" },
    },
    select: { tontine: { select: { id: true, creatorUserId: true } } },
  });
});
