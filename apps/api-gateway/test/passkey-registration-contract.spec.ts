/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

const source = (path: string) => readFile(new URL(`../src/${path}`, import.meta.url), "utf8");

test("passkey registration endpoints require self-service identity authority", async () => {
  const controller = await source("identity/passkey.controller.ts");
  assert.match(controller, /registration\/options/);
  assert.match(controller, /registration\/verify/);
  assert.equal(
    [...controller.matchAll(/RequireSelfPermissions\("identity\.passkey\.manage"\)/g)].length,
    6,
  );
});

test("passkey revocation is MFA protected, audited and clears active session assurance", async () => {
  const [controller, service] = await Promise.all([
    source("identity/passkey.controller.ts"),
    source("identity/passkey.service.ts"),
  ]);
  assert.match(controller, /@Delete\(":passkeyId"\)[\s\S]*@RequireMfa\(\)/);
  assert.match(service, /action: "identity\.passkey\.revoke"/);
  assert.match(service, /authenticationAssurance: "PASSWORD", mfaVerifiedAt: null/);
  assert.match(service, /where: \{ id: passkeyId, userId, revokedAt: null \}/);
});

test("passkey verification binds origin, RP, user verification and a one-time challenge", async () => {
  const service = await source("identity/passkey.service.ts");
  const registration = service.slice(
    service.indexOf("async verifyRegistration"),
    service.indexOf("async createAuthenticationOptions"),
  );
  assert.match(service, /expectedOrigin: this\.origin/);
  assert.match(service, /expectedRPID: this\.rpId/);
  assert.match(service, /requireUserVerification: true/);
  assert.match(service, /challengeHash: this\.tokens\.hash\(options\.challenge\)/);
  assert.match(service, /consumedAt: null/);
  assert.match(service, /claimed\.count !== 1/);
  assert.doesNotMatch(registration, /authenticationAssurance:\s*"PHISHING_RESISTANT"/);
});

test("passkey authentication advances the counter and elevates only the bound session", async () => {
  const service = await source("identity/passkey.service.ts");
  assert.match(service, /purpose: "AUTHENTICATION"/);
  assert.match(service, /newCounter/);
  assert.match(service, /authenticationAssurance: "PHISHING_RESISTANT"/);
  assert.match(service, /mfaVerifiedAt: now/);
  assert.match(service, /id: authentication\.sessionId/);
});
