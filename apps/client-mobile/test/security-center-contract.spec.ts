import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(
  fileURLToPath(new URL("../src/screens/SecurityCenterScreen.tsx", import.meta.url)),
  "utf8",
);
const navigationSource = readFileSync(
  fileURLToPath(new URL("../src/navigation/MainNavigation.tsx", import.meta.url)),
  "utf8",
);
const apiSource = readFileSync(
  fileURLToPath(new URL("../src/api/security-sessions.ts", import.meta.url)),
  "utf8",
);

void test("security center refuses offline cached security data", () => {
  assert.equal(
    source.includes("Les données de sécurité ne sont pas affichées depuis un cache local."),
    true,
  );
});

void test("security center does not pretend native passkey enrollment is ready", () => {
  assert.match(source, /pont\s+natif\s+compatible/);
  assert.match(source, /ne\s+sera\s+proposé\s+dans\s+l’app\s+que\s+lorsque/);
});

void test("profile routes to the dedicated security center", () => {
  assert.equal(navigationSource.includes("SecurityCenterScreen"), true);
  assert.match(
    navigationSource,
    /onOpenSecurityCenter=\{\(\) =>\s*\{?\s*setActive\("SecurityCenter"\)/,
  );
});

void test("security center can revoke every server-side session and then clears local access", () => {
  assert.match(source, /revokeAllSecuritySessions/);
  assert.match(source, /Déconnecter tous les appareils/);
  assert.match(source, /runtime\.onLogout\(\)/);
  assert.match(apiSource, /const path = "\/v1\/identity\/access\/sessions"/);
  assert.match(apiSource, /request\(session, path, "DELETE", fetcher\)/);
});

void test("failed sections remain distinguishable from empty results without blocking other sections", () => {
  assert.ok(source.includes("Promise.allSettled"));
  assert.ok(source.includes('nextSessions.status === "fulfilled"'));
  assert.ok(source.includes("Impossible de vérifier les sessions actives."));
  assert.ok(source.includes("Impossible de vérifier les passkeys actives."));
});

void test("security center exposes real device metadata and security alerts", () => {
  assert.match(source, /applicationVersion/);
  assert.match(source, /getClientNotifications/);
  assert.match(source, /category === "SECURITY"/);
  assert.match(source, /Alertes de sécurité récentes/);
});
