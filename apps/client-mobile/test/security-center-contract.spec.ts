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
