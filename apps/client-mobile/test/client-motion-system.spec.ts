import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { canonicalMansaClientVisualDirection as visual } from "../src/theme/canonical-visual-direction";
import {
  clientMotion,
  clientMotionIsReduced,
  defaultMotionPreferences,
  parseClientMotionPreferences,
  resolveClientMotion,
} from "../src/theme/client-motion";

const source = (path: string) => readFileSync(new URL(`../src/${path}`, import.meta.url), "utf8");

void test("the native preference has priority over all three local levels", () => {
  assert.equal(clientMotionIsReduced("full", true), true);
  assert.equal(clientMotionIsReduced("full", false, false), true);
  assert.equal(clientMotionIsReduced("reduced", false), true);
  assert.equal(clientMotionIsReduced("subtle", false), false);
  assert.equal(clientMotionIsReduced("full", false), false);
  assert.deepEqual(resolveClientMotion("detail", true, true, "full"), clientMotion.settled);
  assert.deepEqual(resolveClientMotion("detail", false, true, "reduced"), clientMotion.settled);
  assert.equal(resolveClientMotion("detail", false, true, "full").offset, 12);
});

void test("preferences are local, versioned, and corrupt records never opt in to vibration", () => {
  assert.deepEqual(parseClientMotionPreferences(null), defaultMotionPreferences);
  assert.deepEqual(parseClientMotionPreferences("invalid"), defaultMotionPreferences);
  assert.deepEqual(
    parseClientMotionPreferences('{"version":2,"level":"full","vibration":true}'),
    defaultMotionPreferences,
  );
  assert.deepEqual(
    parseClientMotionPreferences('{"version":1,"level":"reduced","vibration":true}'),
    { level: "reduced", vibration: true, activitySound: false },
  );
  const provider = source("components/ClientMotionPreferences.tsx");
  assert.match(provider, /MotionReductionProvider/);
  assert.doesNotMatch(provider, /fetch\(|accessToken/);
  assert.match(source("screens/WalletHistoryScreen.tsx"), /if \(vibration\) Vibration\.vibrate/);
});

void test("activity sound requires explicit local opt-in and uses foreground playback only", () => {
  const record = { version: 1, level: "subtle", vibration: false };
  assert.equal(parseClientMotionPreferences(JSON.stringify(record)).activitySound, false);
  assert.equal(
    parseClientMotionPreferences(JSON.stringify({ ...record, activitySound: "yes" })).activitySound,
    false,
  );
  assert.equal(
    parseClientMotionPreferences(JSON.stringify({ ...record, activitySound: true })).activitySound,
    true,
  );
  const hook = source("hooks/useActivityTick.ts");
  assert.ok(hook.includes("playsInSilentMode: false"));
  assert.ok(hook.includes('interruptionMode: "mixWithOthers"'));
  assert.ok(hook.includes('AppState.currentState === "active"'));
  assert.ok(hook.includes("activePlayer.current === player"));
  assert.ok(hook.includes("player?.remove()"));
});

void test("global navigation uses brief fades and details have bounded movement", () => {
  assert.equal(resolveClientMotion("space", false, true).offset, 0);
  assert.equal(resolveClientMotion("detail", false, true).offset, 8);
  assert.equal(resolveClientMotion("detail", false, true).duration, 280);
  for (const kind of ["space", "detail", "entry"] as const) {
    assert.deepEqual(resolveClientMotion(kind, true, true), clientMotion.settled);
    assert.deepEqual(resolveClientMotion(kind, false, false), clientMotion.settled);
  }
});

function luminance(hex: string) {
  const linear = (start: number) => {
    const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(1) + 0.7152 * linear(3) + 0.0722 * linear(5);
}

function contrast(first: string, second: string) {
  const a = luminance(first);
  const b = luminance(second);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

void test("graphite foundations, five distinct accents and functional text remain legible", () => {
  const {
    raisedSurface,
    textPrimary,
    textSecondary,
    primaryCta,
    primaryCtaText,
    positive,
    danger,
  } = visual.foundations;
  const accents = Object.values(visual.spaces).map(({ accent }) => accent);
  assert.equal(new Set(accents).size, 5);
  for (const color of [textPrimary, textSecondary, positive, danger, ...accents]) {
    assert.ok(contrast(color, raisedSurface) >= 4.5, `${color} must read against graphite`);
  }
  assert.ok(contrast(primaryCta, primaryCtaText) >= 4.5);
});

void test("shared motion keeps route identity, Jini gestures and immediate controls", () => {
  const frame = source("components/ClientMotionFrame.tsx");
  assert.match(frame, /useNativeDriver: true/);
  assert.match(frame, /isInteraction: false/);
  assert.match(frame, /animation\.stop\(\)/);
  assert.doesNotMatch(frame, /key=\{route\}/);
  assert.match(source("navigation/MainNavigation.tsx"), /<ClientMotionFrame/);
  assert.match(
    source("app/ClientApp.tsx"),
    /enabled=\{!restoring && session === null && !signOutFailed\}/,
  );
  assert.match(source("components/ClientModal.tsx"), /reducedMotion \? "none" : animationType/);
  assert.match(source("screens/OnboardingScreen.tsx"), /animated: !reducedMotion/);
});
