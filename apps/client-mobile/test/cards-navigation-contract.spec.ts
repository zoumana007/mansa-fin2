import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const source = readFileSync(
  fileURLToPath(new URL("../src/navigation/MainNavigation.tsx", import.meta.url)),
  "utf8",
);

void test("cards header route uses real CardsScreen and preserves return space", () => {
  assert.equal(source.includes("import { CardsScreen }"), true);
  assert.match(
    source,
    /<CardsScreen\s+\{\.\.\.runtime\}\s+onBack=\{\(\) =>\s*\{?\s*setActive\(featureReturnTo\)/,
  );
});
