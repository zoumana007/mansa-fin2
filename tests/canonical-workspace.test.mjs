import assert from "node:assert/strict";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { canonicalClientLaunch } from "../scripts/start-client-local.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

void test("the launcher binds Expo to the explicitly selected canonical repository", () => {
  const launch = canonicalClientLaunch(root, root);
  assert.equal(launch.root, realpathSync(root));
  assert.equal(launch.cwd, fileURLToPath(new URL("../apps/client-mobile", import.meta.url)));
  assert.equal(launch.command, "pnpm");
  assert.deepEqual(launch.args, [
    "exec",
    "expo",
    "start",
    "--localhost",
    "--ios",
    "--port",
    "8081",
  ]);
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
