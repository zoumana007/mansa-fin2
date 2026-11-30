import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("a shared tontine part requires a complete 100 percent allocation", async () => {
  const service = new TontineService({} as never, {} as never, {} as never);
  await assert.rejects(
    service.createParticipationShare("creator-id", "tnt_reference", {
      payoutMode: "SHARED",
      holderHandles: ["amina", "fatou"],
      allocationBps: [4_000, 5_000],
    }),
    /allocation must equal 100 percent/,
  );
});

void test("the last co-holder acceptance activates a shared tontine part", async () => {
  const calls: string[] = [];
  const database = {
    tontineParticipationShareHolder: {
      findFirst: () =>
        Promise.resolve({
          id: "holder-id",
          shareId: "share-id",
          acceptedAt: null,
          member: { termsVersionAccepted: "v1", termsAcceptedAt: new Date(0) },
          share: {
            id: "share-id",
            tontineId: "tontine-id",
            status: "PENDING_ACCEPTANCE",
            tontine: { status: "DRAFT", termsVersion: "v1" },
          },
        }),
      updateMany: () => {
        calls.push("holder");
        return Promise.resolve({ count: 1 });
      },
      count: () => Promise.resolve(0),
    },
    tontineParticipationShare: {
      updateMany: () => {
        calls.push("share");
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
    $transaction: (callback: (client: typeof database) => Promise<unknown>) => callback(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  const result = await service.acceptParticipationShare(
    "member-id",
    "tnt_reference",
    "tns_reference",
  );

  assert.deepEqual(result, { publicReference: "tns_reference", status: "ACTIVE", accepted: true });
  assert.deepEqual(calls, ["holder", "share", "audit"]);
});
