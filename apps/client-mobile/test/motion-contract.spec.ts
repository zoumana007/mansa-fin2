import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { motionPressFeedback } from "../../../packages/mobile-ui/src/motion-feedback";

const headerSource = readFileSync(
  fileURLToPath(new URL("../src/components/ClientSpaceHeader.tsx", import.meta.url)),
  "utf8",
);
const reducedMotionSource = readFileSync(
  fileURLToPath(new URL("../../../packages/mobile-ui/src/useReducedMotion.ts", import.meta.url)),
  "utf8",
);

void test("press feedback stays inside the subtle 0.97-0.99 scale band", () => {
  assert.equal(motionPressFeedback.scale, 0.985);
  assert.equal(motionPressFeedback.durationMs, 140);
});

void test("shared motion honors the system reduced-motion preference", () => {
  assert.equal(reducedMotionSource.includes("isReduceMotionEnabled"), true);
  assert.equal(reducedMotionSource.includes("reduceMotionChanged"), true);
});

void test("contextual header search uses the same shared motion primitive", () => {
  assert.equal(headerSource.includes("MotionPressable"), true);
});
