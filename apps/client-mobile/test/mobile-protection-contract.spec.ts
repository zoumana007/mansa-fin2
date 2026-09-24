import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

void test("authenticated mobile sessions retain native lock and capture protection", async () => {
  const source = await readFile(new URL("../src/app/ClientApp.tsx", import.meta.url), "utf8");
  assert.match(source, /LocalAuthentication\.authenticateAsync/);
  assert.match(source, /AppState\.addEventListener/);
  assert.match(source, /usePreventScreenCapture\("mansa-authenticated"\)/);
  assert.match(source, /session === null \? null : <AuthenticatedScreenCaptureGuard/);
});
