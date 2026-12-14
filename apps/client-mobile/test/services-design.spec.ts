import assert from "node:assert/strict";
import test from "node:test";
import { SERVICE_CATEGORIES } from "../src/api/services";
import { demoBills, resolveDemoBill, servicesDemo } from "../src/screens/services-demo";
import {
  normalizeServiceQuery,
  serviceShortcuts,
  servicesDesign,
  servicesUniverseOrder,
} from "../src/screens/services-design";

void test("Services covers all eight administrative universes with stable ordering", () => {
  assert.equal(servicesUniverseOrder.length, 8);
  assert.deepEqual([...servicesUniverseOrder].sort(), [...SERVICE_CATEGORIES].sort());
  for (const key of servicesUniverseOrder) assert.ok(servicesDesign[key].title);
});

void test("shortcut and search taxonomy is accent-insensitive and does not contain organization fixtures", () => {
  assert.equal(normalizeServiceQuery(" ÉCHÉANCES "), "echeances");
  assert.equal(serviceShortcuts.length, 12);
  assert.deepEqual(
    serviceShortcuts.find(([title]) => title === "Électricité"),
    ["Électricité", "BILLS", "electric"],
  );
});

void test("each Services category has its own fictional organization and only bills resolve to bills", () => {
  assert.equal(
    new Set(Object.values(servicesDemo).map(({ organization }) => organization)).size,
    8,
  );
  assert.equal(resolveDemoBill("Passeport"), null);
  assert.equal(resolveDemoBill("Carte grise"), null);
  assert.equal(resolveDemoBill("Eau"), "Eau");
  assert.notEqual(demoBills.Eau.total, demoBills.Électricité.total);
});
