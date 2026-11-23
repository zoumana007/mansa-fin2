import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";

const readScreen = (name: string) =>
  readFile(new URL(`../src/screens/${name}.tsx`, import.meta.url), "utf8");

void test("login keeps secure device-bound authentication in the glass account shell", async () => {
  const source = await readScreen("LoginScreen");
  assert.match(source, /getOrCreateDeviceIdentifier/);
  assert.match(source, /secureTextEntry/);
  assert.match(source, /setPassword\(""\)/);
  assert.match(source, /GlassPanel/);
  assert.match(source, /clientSpaceThemes\.home/);
  assert.match(source, /KeyboardAvoidingView/);
  assert.match(source, /keyboardShouldPersistTaps="handled"/);
});

void test("KYC enables manual uploads only on a server-authorized runtime action", async () => {
  const source = await readScreen("KycScreen");
  assert.match(source, /getKycRuntime/);
  assert.match(source, /startInitialKyc/);
  assert.match(source, /allowedActions\.includes\("UPLOAD_DOCUMENTS"\)/);
  assert.match(source, /pickPrivateDocument/);
  assert.match(source, /aucun fournisseur KYC vérifié/);
  assert.match(source, /GlassPanel accentColor=\{kycTheme\.accent\}/);
});

void test("profile session overview stays authenticated and server-backed", async () => {
  const source = await readScreen("SessionScreen");
  assert.match(source, /getClientProfileOverview/);
  assert.match(source, /listSecuritySessions/);
  assert.match(source, /revokeSecuritySession/);
  assert.match(source, /GlassPanel/);
  assert.match(source, /onOpenNotificationPreferences/);
  assert.match(source, /name="chevronRight"/);
  assert.doesNotMatch(source, /rowChevron/);
});
