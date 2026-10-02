import assert from "node:assert/strict";
import test from "node:test";

import { CapabilityDecisionService } from "../src/capability/capability-decision.service.js";

void test("client capability evaluation derives country from the authenticated user", async () => {
  const previousNodeEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = "development";
  let context: unknown;
  try {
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
    assert.equal(decision.allowed, true);
    assert.equal(decision.reasonCode, "LOCAL_DEVELOPMENT_DEFAULT");
    assert.deepEqual(context, {
      where: { key: "projects", status: "PUBLISHED" },
      include: { rules: { where: { status: "PUBLISHED" } } },
    });
    const cards = await service.evaluate({
      capabilityKey: "cards",
      countryCode: "ML",
      environment: "DEVELOPMENT",
      surface: "CLIENT",
    });
    assert.equal(cards.allowed, true);
    assert.equal(cards.reasonCode, "LOCAL_DEVELOPMENT_DEFAULT");
  } finally {
    if (previousNodeEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnvironment;
  }
});

void test("local development capability defaults never apply outside development", async () => {
  const previousNodeEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  try {
    const service = new CapabilityDecisionService({
      capabilityDefinition: { findFirst: () => Promise.resolve(null) },
    } as never);
    const decision = await service.evaluate({
      capabilityKey: "savingsVaults",
      environment: "DEVELOPMENT",
      surface: "CLIENT",
    });
    assert.equal(decision.allowed, false);
    assert.equal(decision.reasonCode, "CONFIG_UNAVAILABLE");
  } finally {
    if (previousNodeEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnvironment;
  }
});
