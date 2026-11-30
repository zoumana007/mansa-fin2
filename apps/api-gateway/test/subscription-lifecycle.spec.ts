import assert from "node:assert/strict";
import test from "node:test";

import { SubscriptionLifecycleService } from "../src/subscription/subscription-lifecycle.service.js";

void test("due cancellations only transition matching scheduled subscriptions", async () => {
  let receivedWhere: unknown;
  const service = new SubscriptionLifecycleService({
    subscription: {
      updateMany: (input: { where: unknown }) => {
        receivedWhere = input.where;
        return Promise.resolve({ count: 1 });
      },
    },
  } as never);
  assert.equal(await service.finalizeDueCancellations(new Date("2026-01-02T00:00:00Z")), 1);
  assert.deepEqual(receivedWhere, {
    status: "CANCEL_AT_PERIOD_END",
    cancelAt: { lte: new Date("2026-01-02T00:00:00Z") },
  });
});
