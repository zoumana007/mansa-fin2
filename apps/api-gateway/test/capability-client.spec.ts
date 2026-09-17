import assert from "node:assert/strict";
import test from "node:test";

import { CapabilityDecisionService } from "../src/capability/capability-decision.service.js";

void test("client capability evaluation derives country from the authenticated user", async () => {
  let context: unknown;
  const service = new CapabilityDecisionService({
    user: { findUnique: () => Promise.resolve({ countryCode: "ML" }) },
    capabilityDefinition: {
      findFirst: (value: unknown) => {
        context = value;
        return Promise.resolve(null);
      },
    },
  } as never);
  const decision = await service.evaluateForClient("user-a", "projects");
  assert.equal(decision.allowed, false);
  assert.deepEqual(context, {
    where: { key: "projects", status: "PUBLISHED" },
    include: { rules: { where: { status: "PUBLISHED" } } },
  });
});
