/* eslint-disable @typescript-eslint/no-floating-promises -- node:test registers tests synchronously. */
import assert from "node:assert/strict";
import test from "node:test";

import {
  canonicalMansaClientVisualDirection,
  MANSA_CLIENT_SPACES,
} from "../src/theme/canonical-visual-direction";

test("the canonical Mansa Client direction preserves exactly five spaces", () => {
  assert.deepEqual(MANSA_CLIENT_SPACES, ["home", "transfers", "finance", "plus", "services"]);
  assert.deepEqual(Object.keys(canonicalMansaClientVisualDirection.spaces), MANSA_CLIENT_SPACES);
});

test("the direction stays approval-gated and uses semantic foundation colours", () => {
  assert.equal(canonicalMansaClientVisualDirection.status, "screen-by-screen-approval-required");
  assert.equal(canonicalMansaClientVisualDirection.foundations.primaryCtaText, "#101216");
  assert.notEqual(
    canonicalMansaClientVisualDirection.foundations.positive,
    canonicalMansaClientVisualDirection.foundations.danger,
  );
  assert.equal(canonicalMansaClientVisualDirection.componentPrinciples.density, "compact");
});
