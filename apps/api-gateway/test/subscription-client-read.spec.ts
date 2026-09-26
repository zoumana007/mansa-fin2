import assert from "node:assert/strict";
import test from "node:test";

import { NotFoundException } from "@nestjs/common";
import { SubscriptionService } from "../src/subscription/subscription.service.js";

void test("subscription details are scoped to their subscriber", async () => {
  const service = new SubscriptionService(
    {
      subscription: { findFirst: () => Promise.resolve(null) },
    } as never,
  );

  await assert.rejects(
    service.getForSubscriber("user-a", "sub_private"),
    (error: unknown) => error instanceof NotFoundException,
  );
});
