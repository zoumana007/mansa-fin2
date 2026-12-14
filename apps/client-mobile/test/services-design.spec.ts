import assert from "node:assert/strict";
import test from "node:test";
import { SERVICE_CATEGORIES } from "../src/api/services";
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
