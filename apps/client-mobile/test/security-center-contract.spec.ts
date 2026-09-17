import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(fileURLToPath(new URL("../src/screens/SecurityCenterScreen.tsx", import.meta.url)), "utf8");
const navigationSource = readFileSync(fileURLToPath(new URL("../src/navigation/MainNavigation.tsx", import.meta.url)), "utf8");

test("security center refuses offline cached security data", () => {
  assert.equal(source.includes("Les données de sécurité ne sont pas affichées depuis un cache local."), true);
});

test("security center does not pretend native passkey enrollment is ready", () => {
  assert.equal(source.includes("pont natif compatible"), true);
  assert.equal(source.includes("ne sera proposé dans l’app que lorsque"), true);
});

test("profile routes to the dedicated security center", () => {
  assert.equal(navigationSource.includes("SecurityCenterScreen"), true);
  assert.equal(navigationSource.includes('onOpenSecurityCenter={() => setActive("SecurityCenter")}'), true);
});
