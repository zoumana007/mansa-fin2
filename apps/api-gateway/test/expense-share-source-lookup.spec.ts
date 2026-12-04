import assert from "node:assert/strict";
import test from "node:test";
import { TransferService } from "../src/transfer/transfer.service.js";

void test("source lookup scopes the share and its participants to the authenticated creator", async () => {
  const share = { publicReference: "existing", participants: [] };
  const service = new TransferService(
    {
      expenseShare: {
        findFirst(args: unknown) {
          assert.deepEqual(args, {
            where: { creatorUserId: "creator", sourceTransactionId: "source" },
            include: { participants: true },
          });
          return Promise.resolve(share);
        },
      },
    } as never,
    {} as never,
  );
  assert.deepEqual(await service.findExpenseShareForSource("source", "creator"), { share });
});
