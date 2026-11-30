import assert from "node:assert/strict";
import test from "node:test";
import { TontineService } from "../src/tontine/tontine.service.js";

void test("an expired decision is persisted before the voter receives the conflict", async () => {
  const calls: { target: string; value: unknown }[] = [];
  const database = {
    tontineDecision: {
      findFirst: () =>
        Promise.resolve({
          id: "decision-id",
          publicReference: "tnd_reference",
          status: "VOTING",
          expiresAt: new Date(0),
        }),
      updateMany: (value: unknown) => {
        calls.push({ target: "decision", value });
        return Promise.resolve({ count: 1 });
      },
    },
  };
  const prisma = {
    $transaction: async (callback: (client: typeof database) => Promise<unknown>) =>
      callback(database),
  };
  const service = new TontineService(prisma as never, {} as never, {} as never);

  await assert.rejects(
    service.voteDecision("member-id", "tnt_reference", "tnd_reference", "APPROVE"),
    /Decision has expired/,
  );

  assert.deepEqual(
    calls.map((call) => call.target),
    ["decision"],
  );
  const request = calls[0]?.value as {
    where: { id: string; status: string; expiresAt: { lte: unknown } };
    data: unknown;
  };
  assert.deepEqual(request.data, { status: "EXPIRED" });
  assert.equal(request.where.id, "decision-id");
  assert.equal(request.where.status, "VOTING");
  assert.ok(request.where.expiresAt.lte instanceof Date);
});
