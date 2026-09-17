import assert from "node:assert/strict";
import test from "node:test";

import { parseServicesRuntime } from "../src/api/services";

const capability = {
  allowed: true,
  backendEnabled: true,
  configVersion: 1,
  mode: "ENABLED",
  newOperationsEnabled: true,
  reasonCode: "ALLOWED",
  servicingEnabled: true,
  visible: true,
  clientPresentation: "STANDARD",
  clientMessage: null,
};

void test("Services accepts a truthful empty runtime", () => {
  const runtime = parseServicesRuntime({
    schemaVersion: 1,
    state: "EMPTY",
    capability,
    snapshot: null,
    message: "Aucun service publié.",
  });

  assert.equal(runtime.state, "EMPTY");
  assert.equal(runtime.snapshot, null);
});

void test("Services accepts a published service with declared identification methods", () => {
  const runtime = parseServicesRuntime({
    schemaVersion: 1,
    state: "READY",
    capability,
    message: "Catalogue disponible.",
    snapshot: {
      id: "snapshot-1",
      version: 2,
      countryCode: "ML",
      locale: "fr-ML",
      publishedAt: "2026-09-17T00:00:00.000Z",
      validFrom: "2026-09-17T00:00:00.000Z",
      validUntil: null,
      schemaVersion: 1,
      contentHash: "hash",
      status: "PUBLISHED",
      services: [
        {
          serviceId: "service-1",
          version: 1,
          name: "Service test",
          organizationName: "Organisme test",
          countryCode: "ML",
          category: "PUBLIC_SERVICES",
          availability: "ACTIVE",
          description: "Service publié de test.",
          identificationMethods: ["CASE_REFERENCE", "QR_SCAN"],
          supportsSavedReferences: true,
          supportsDraftResume: true,
          supportsAppointments: false,
          supportsDocuments: true,
          supportsPayment: true,
          paymentAndCaseStatusesSeparated: true,
          capabilityRequirements: ["services"],
        },
      ],
    },
  });

  assert.equal(runtime.snapshot?.services[0]?.identificationMethods[0], "CASE_REFERENCE");
});

void test("Services rejects an unknown identification method", () => {
  assert.throws(() =>
    parseServicesRuntime({
      schemaVersion: 1,
      state: "READY",
      capability,
      message: "Catalogue disponible.",
      snapshot: {
        id: "snapshot-1",
        version: 2,
        countryCode: "ML",
        locale: "fr-ML",
        publishedAt: "2026-09-17T00:00:00.000Z",
        validFrom: "2026-09-17T00:00:00.000Z",
        validUntil: null,
        schemaVersion: 1,
        contentHash: "hash",
        status: "PUBLISHED",
        services: [
          {
            serviceId: "service-1",
            version: 1,
            name: "Service test",
            organizationName: "Organisme test",
            countryCode: "ML",
            category: "PUBLIC_SERVICES",
            availability: "ACTIVE",
            description: "Service publié de test.",
            identificationMethods: ["UNSAFE_MAGIC_SCAN"],
            supportsSavedReferences: false,
            supportsDraftResume: false,
            supportsAppointments: false,
            supportsDocuments: false,
            supportsPayment: false,
            paymentAndCaseStatusesSeparated: true,
            capabilityRequirements: [],
          },
        ],
      },
    }),
  );
});

void test("Services rejects a snapshot attached to EMPTY state", () => {
  assert.throws(() =>
    parseServicesRuntime({
      schemaVersion: 1,
      state: "EMPTY",
      capability,
      snapshot: {},
      message: "Aucun service publié.",
    }),
  );
});
