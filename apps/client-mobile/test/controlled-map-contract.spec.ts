import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("controlled map does not embed a public tile provider", async () => {
  const source = await readFile(new URL("../src/maps/ControlledMap.tsx", import.meta.url), "utf8");
  assert.match(source, /@maplibre\/maplibre-react-native/);
  assert.match(source, /styleUrl: string/);
  assert.doesNotMatch(source, /openstreetmap|maptiler|googleapis|mapbox/i);
});
