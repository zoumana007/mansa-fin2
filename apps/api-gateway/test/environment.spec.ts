/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { test } from "node:test";

import { validateEnvironment } from "../src/config/environment.js";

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
