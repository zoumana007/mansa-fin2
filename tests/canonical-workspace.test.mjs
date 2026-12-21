import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  assertMetroPortAvailable,
  canonicalClientLaunch,
  waitForMetro,
} from "../scripts/start-client-local.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

void test("the launcher binds Expo to the explicitly selected canonical repository", () => {
  const launch = canonicalClientLaunch(root, root);
  assert.equal(launch.root, realpathSync(root));
  assert.equal(launch.cwd, fileURLToPath(new URL("../apps/client-mobile", import.meta.url)));
  assert.equal(launch.command, process.execPath);
  assert.deepEqual(launch.args, [
    fileURLToPath(new URL("../apps/client-mobile/node_modules/expo/bin/cli", import.meta.url)),
    "start",
    "--localhost",
    "--port",
    "8081",
    "--max-workers",
    "2",
  ]);
  assert.equal(launch.iosBundleIdentifier, "com.mansa.client");
});

void test("a different worktree is rejected before Expo can start", () => {
  assert.throws(
    () => canonicalClientLaunch(root, fileURLToPath(new URL("../apps", import.meta.url))),
    /canonical/i,
  );
});

void test("a missing canonical directory fails closed without a fallback checkout", () => {
  assert.throws(() => canonicalClientLaunch(root, `${root}/.missing-canonical-workspace`));
});

void test("native launch waits for the actual Metro readiness response", async () => {
  let attempts = 0;
  await waitForMetro(
    () => {
      attempts++;
      return Promise.resolve(
        new Response(attempts === 1 ? "not ready" : "packager-status:running"),
      );
    },
    1000,
    () => Promise.resolve(),
  );
  assert.equal(attempts, 2);
});

void test("missing Metro readiness times out without opening an application", async () => {
  await assert.rejects(
    waitForMetro(() => {
      throw new Error("must not fetch after deadline");
    }, 0),
    /did not become ready/,
  );
});

void test("an existing Metro process is never silently reused for another checkout", async () => {
  await assert.rejects(
    assertMetroPortAvailable(() => Promise.resolve(true)),
    /already in use/,
  );
  await assertMetroPortAvailable(() => Promise.resolve(false));
});
