import assert from "node:assert/strict";
import test from "node:test";

import { resolveCapabilityDecision } from "../src/capability/capability-decision.js";

const now = new Date("2026-10-01T12:00:00.000Z");

void test("unknown capabilities fail closed", () => {
  assert.deepEqual(
    resolveCapabilityDecision(null, { capabilityKey: "projects", surface: "CLIENT" }, now),
    {
      allowed: false,
      backendEnabled: false,
      clientMessage: null,
      clientPresentation: "STANDARD",
      configVersion: null,
      mode: "DISABLED",
      newOperationsEnabled: false,
      reasonCode: "CONFIG_UNAVAILABLE",
      servicingEnabled: false,
      visible: false,
    },
  );
});

void test("a more specific published rule wins without allowing financial operations implicitly", () => {
  const decision = resolveCapabilityDecision(
    {
      defaultBackendEnabled: false,
      defaultMode: "DISABLED",
      defaultNewOperationsEnabled: false,
      defaultServicingEnabled: false,
      defaultVisible: false,
      key: "projects",
      rules: [
        {
          backendEnabled: true,
          configVersion: 1,
          countryCode: null,
          effectiveFrom: null,
          effectiveUntil: null,
          environment: "DEVELOPMENT",
          mode: "ENABLED",
          newOperationsEnabled: true,
          partnerReference: null,
          priority: 1,
          reasonCode: "AVAILABLE",
          servicingEnabled: true,
          surface: "CLIENT",
          visible: true,
        },
        {
          backendEnabled: true,
          configVersion: 2,
          countryCode: "ML",
          effectiveFrom: null,
          effectiveUntil: null,
          environment: "DEVELOPMENT",
          mode: "SERVICING_ONLY",
          newOperationsEnabled: false,
          partnerReference: null,
          priority: 1,
          reasonCode: "READINESS_LIMITED",
          servicingEnabled: true,
          surface: "CLIENT",
          visible: true,
        },
      ],
    },
    { capabilityKey: "projects", countryCode: "ML", environment: "DEVELOPMENT", surface: "CLIENT" },
    now,
  );

  assert.equal(decision.mode, "SERVICING_ONLY");
  assert.equal(decision.newOperationsEnabled, false);
  assert.equal(decision.configVersion, 2);
});

void test("expired rules do not override a safe default", () => {
  const decision = resolveCapabilityDecision(
    {
      defaultBackendEnabled: false,
      defaultMode: "DISABLED",
      defaultNewOperationsEnabled: false,
      defaultServicingEnabled: false,
      defaultVisible: false,
      key: "creditModule",
      rules: [
        {
          backendEnabled: true,
          configVersion: 2,
          countryCode: null,
          effectiveFrom: null,
          effectiveUntil: new Date("2026-10-01T11:59:00.000Z"),
          environment: null,
          mode: "ENABLED",
          newOperationsEnabled: true,
          partnerReference: null,
          priority: 9,
          reasonCode: "AVAILABLE",
          servicingEnabled: true,
          surface: "CLIENT",
          visible: true,
        },
      ],
    },
    { capabilityKey: "creditModule", surface: "CLIENT" },
    now,
  );

  assert.equal(decision.allowed, false);
  assert.equal(decision.reasonCode, "ADMIN_DISABLED");
});

void test("published presentation controls are returned without enabling a capability", () => {
  const decision = resolveCapabilityDecision(
    {
      defaultBackendEnabled: false,
      defaultMode: "DISABLED",
      defaultNewOperationsEnabled: false,
      defaultServicingEnabled: false,
      defaultVisible: false,
      key: "creditModule",
      rules: [
        {
          backendEnabled: false,
          clientMessage: "Le crédit arrive prochainement dans votre pays.",
          clientPresentation: "COMING_SOON",
          configVersion: 3,
          countryCode: "ML",
          effectiveFrom: null,
          effectiveUntil: null,
          environment: "DEVELOPMENT",
          mode: "DISABLED",
          newOperationsEnabled: false,
          partnerReference: null,
          priority: 2,
          reasonCode: "PARTNER_PENDING",
          servicingEnabled: false,
          surface: "CLIENT",
          visible: true,
        },
      ],
    },
    {
      capabilityKey: "creditModule",
      countryCode: "ML",
      environment: "DEVELOPMENT",
      surface: "CLIENT",
    },
    now,
  );

  assert.equal(decision.allowed, false);
  assert.equal(decision.clientPresentation, "COMING_SOON");
  assert.equal(decision.clientMessage, "Le crédit arrive prochainement dans votre pays.");
});
