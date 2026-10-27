/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { validateEnvironment } from "../src/config/environment.js";

const evidenceBase = {
  DATABASE_URL: "postgresql://localhost/mansa",
  ACCESS_TOKEN_SECRET: "a".repeat(32),
  TOKEN_HASH_SECRET: "b".repeat(32),
  WEBAUTHN_ORIGIN: "http://localhost:3000",
  WEBAUTHN_RP_ID: "localhost",
};
const evidenceStorage = {
  TONTINE_EVIDENCE_STORAGE_ENDPOINT: "https://storage.example",
  TONTINE_EVIDENCE_STORAGE_BUCKET: "evidence",
  TONTINE_EVIDENCE_STORAGE_ACCESS_KEY: "test-only",
  TONTINE_EVIDENCE_STORAGE_SECRET_KEY: "test-only-not-a-secret",
};

test("Budget alert reconciliation activation is explicit and does not enable itself by default", () => {
  assert.equal(validateEnvironment(evidenceBase).MANSA_BUDGET_ALERT_SWEEP_ENABLED, undefined);
  assert.equal(
    validateEnvironment({ ...evidenceBase, MANSA_BUDGET_ALERT_SWEEP_ENABLED: "true" })
      .MANSA_BUDGET_ALERT_SWEEP_ENABLED,
    true,
  );
  assert.equal(
    validateEnvironment({ ...evidenceBase, MANSA_BUDGET_ALERT_SWEEP_ENABLED: "false" })
      .MANSA_BUDGET_ALERT_SWEEP_ENABLED,
    false,
  );
});

test("financial PDF storage is separate, optional, complete and HTTPS-only outside loopback", () => {
  const storage = {
    FINANCIAL_DOCUMENT_STORAGE_ENDPOINT: "https://archive.example",
    FINANCIAL_DOCUMENT_STORAGE_BUCKET: "financial-private",
    FINANCIAL_DOCUMENT_STORAGE_ACCESS_KEY: "fixture-only",
    FINANCIAL_DOCUMENT_STORAGE_SECRET_KEY: "fixture-only-not-a-secret",
  };
  assert.equal(
    validateEnvironment({ ...evidenceBase, ...evidenceStorage }).FINANCIAL_DOCUMENT_STORAGE_BUCKET,
    undefined,
  );
  assert.equal(
    validateEnvironment({ ...evidenceBase, ...storage }).FINANCIAL_DOCUMENT_STORAGE_BUCKET,
    "financial-private",
  );
  for (const key of Object.keys(storage)) {
    for (const value of [undefined, " ", 12])
      assert.throws(() => validateEnvironment({ ...evidenceBase, ...storage, [key]: value }));
  }
  for (const endpoint of [
    "http://remote.example",
    "https://u:p@archive.example",
    "https://archive.example?secret=x",
    "https://archive.example#x",
    "file:///tmp/archive",
  ]) {
    assert.throws(() =>
      validateEnvironment({
        ...evidenceBase,
        ...storage,
        FINANCIAL_DOCUMENT_STORAGE_ENDPOINT: endpoint,
      }),
    );
  }
  for (const endpoint of ["http://127.0.0.1:9000", "http://localhost:9000", "http://[::1]:9000"]) {
    assert.equal(
      validateEnvironment({
        ...evidenceBase,
        ...storage,
        FINANCIAL_DOCUMENT_STORAGE_ENDPOINT: endpoint,
      }).FINANCIAL_DOCUMENT_STORAGE_ENDPOINT,
      endpoint,
    );
  }
});

test("Tontine storage can be absent but must be complete when enabled", () => {
  assert.equal(validateEnvironment(evidenceBase).TONTINE_EVIDENCE_STORAGE_BUCKET, undefined);
  assert.equal(
    validateEnvironment({ ...evidenceBase, ...evidenceStorage }).TONTINE_EVIDENCE_STORAGE_BUCKET,
    "evidence",
  );
  for (const key of Object.keys(evidenceStorage)) {
    assert.throws(() =>
      validateEnvironment({ ...evidenceBase, ...evidenceStorage, [key]: undefined }),
    );
    assert.throws(() => validateEnvironment({ ...evidenceBase, ...evidenceStorage, [key]: " " }));
    assert.throws(() => validateEnvironment({ ...evidenceBase, ...evidenceStorage, [key]: 12 }));
  }
});

test("Tontine storage rejects remote plaintext and URL credentials", () => {
  for (const endpoint of [
    "http://storage.example",
    "https://user:password@storage.example",
    "file:///tmp/evidence",
  ]) {
    assert.throws(() =>
      validateEnvironment({
        ...evidenceBase,
        ...evidenceStorage,
        TONTINE_EVIDENCE_STORAGE_ENDPOINT: endpoint,
      }),
    );
  }
  for (const endpoint of ["http://localhost:9000", "http://127.0.0.1:9000", "http://[::1]:9000"]) {
    assert.equal(
      validateEnvironment({
        ...evidenceBase,
        ...evidenceStorage,
        TONTINE_EVIDENCE_STORAGE_ENDPOINT: endpoint,
      }).TONTINE_EVIDENCE_STORAGE_ENDPOINT,
      endpoint,
    );
  }
});

test("environment validation rejects short secrets", () => {
  assert.throws(() =>
    validateEnvironment({
      DATABASE_URL: "postgresql://localhost/mansa",
      ACCESS_TOKEN_SECRET: "short",
    }),
  );
});

test("environment validation accepts explicit secure values", () => {
  const environment = validateEnvironment({
    DATABASE_URL: "postgresql://localhost:5432/mansa".padEnd(32, "/"),
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    TOKEN_HASH_SECRET: "b".repeat(32),
    WEBAUTHN_ORIGIN: "http://localhost:3000",
    WEBAUTHN_RP_ID: "localhost",
    PORT: "3001",
  });
  assert.equal(environment.PORT, 3001);
  assert.equal(environment.WEBAUTHN_ORIGIN, "http://localhost:3000");
});

test("environment validation rejects insecure remote WebAuthn origins", () => {
  assert.throws(() =>
    validateEnvironment({
      DATABASE_URL: "postgresql://localhost/mansa",
      ACCESS_TOKEN_SECRET: "a".repeat(32),
      TOKEN_HASH_SECRET: "b".repeat(32),
      WEBAUTHN_ORIGIN: "http://control.mansa.example",
      WEBAUTHN_RP_ID: "control.mansa.example",
    }),
  );
});

test("environment validation rejects a WebAuthn RP outside the origin domain", () => {
  assert.throws(() =>
    validateEnvironment({
      DATABASE_URL: "postgresql://localhost/mansa",
      ACCESS_TOKEN_SECRET: "a".repeat(32),
      TOKEN_HASH_SECRET: "b".repeat(32),
      WEBAUTHN_ORIGIN: "https://control.mansa.example",
      WEBAUTHN_RP_ID: "attacker.example",
    }),
  );
});

test("environment validation rejects a partial private KYC storage configuration", () => {
  assert.throws(() =>
    validateEnvironment({
      DATABASE_URL: "postgresql://localhost/mansa",
      ACCESS_TOKEN_SECRET: "a".repeat(32),
      TOKEN_HASH_SECRET: "b".repeat(32),
      WEBAUTHN_ORIGIN: "http://localhost:3000",
      WEBAUTHN_RP_ID: "localhost",
      KYC_STORAGE_ENDPOINT: "http://localhost:9000",
      KYC_STORAGE_BUCKET: "mansa-kyc",
    }),
  );
});

test("environment validation accepts a complete private KYC storage configuration", () => {
  const environment = validateEnvironment({
    DATABASE_URL: "postgresql://localhost/mansa",
    ACCESS_TOKEN_SECRET: "a".repeat(32),
    TOKEN_HASH_SECRET: "b".repeat(32),
    WEBAUTHN_ORIGIN: "http://localhost:3000",
    WEBAUTHN_RP_ID: "localhost",
    KYC_STORAGE_ENDPOINT: "http://localhost:9000",
    KYC_STORAGE_BUCKET: "mansa-kyc",
    KYC_STORAGE_ACCESS_KEY: "example-access-key",
    KYC_STORAGE_SECRET_KEY: "example-secret-key",
  });
  assert.equal(environment.KYC_STORAGE_BUCKET, "mansa-kyc");
});
