import assert from "node:assert/strict";
import test from "node:test";
import { normalizePlusQuery, plusFieldChoices, plusPreview } from "../src/utils/mansa-plus-preview";

void test("the location picker searches real country names and airport codes", () => {
  const countries = plusFieldChoices("Pays de destination");
  assert.ok(countries.length >= 240);
  assert.equal(
    normalizePlusQuery(countries.find(({ code }) => code === "SN")?.name ?? ""),
    "senegal",
  );
  assert.ok(plusFieldChoices("Aéroport de départ").some(({ name }) => name.endsWith("CDG")));
  assert.ok(plusFieldChoices("Région de destination").some(({ name }) => name === "Afrique"));
});

void test("the display-only fixtures cover every catalogue journey", () => {
  const products = [
    "TRAVEL",
    "FLIGHTS",
    "ESIM",
    "GIFT_CARDS",
    "LOUNGES",
    "FAST_TRACK",
    "EXPERIENCES",
    "EVENTS",
    "TRAVEL_INSURANCE",
    "PARTNERS",
    "DONATIONS",
    "POINTS_POCKET",
  ] as const;
  for (const product of products) assert.ok(plusPreview[product]?.length, product);
});
