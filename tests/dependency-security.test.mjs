import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const lock = await readFile(new URL("pnpm-lock.yaml", root), "utf8");
const policy = await readFile(new URL("pnpm-workspace.yaml", root), "utf8");

await test("resolved dependencies cannot regress below verified security patch floors", () => {
  const floors = {
    next: [16, 4, 1],
    "proxy-addr": [2, 0, 8],
    "shell-quote": [1, 11, 0],
    sharp: [0, 35, 5],
    multer: [2, 5, 0],
    "body-parser": [2, 4, 0],
    effect: [3, 22, 1],
    "node-forge": [1, 4, 1],
    zod: [4, 6, 6],
    "fast-uri": [3, 1, 8],
    "source-map-js": [1, 2, 2],
    compression: [1, 8, 2],
  };
  for (const [name, floor] of Object.entries(floors)) {
    const entries = [
      ...lock.matchAll(new RegExp(`^  ${name}@(\\d+)\\.(\\d+)\\.(\\d+)(?:\\([^\\n]*)?:$`, "gm")),
    ];
    assert.ok(entries.length > 0, `${name} must remain resolved`);
    for (const entry of entries) {
      const version = entry.slice(1, 4).map(Number);
      const delta =
        version
          .map((value, index) => {
            const minimum = floor[index];
            if (minimum === undefined) throw new Error("Missing security version component");
            return value - minimum;
          })
          .find((value) => value !== 0) ?? 0;
      assert.ok(delta >= 0, `${name} ${version.join(".")} is below the verified patch floor`);
    }
  }
  assert.ok(!lock.includes("  js-yaml@4.3.1:"));
  assert.ok(!lock.includes("  js-yaml@5.2.2:"));
  assert.ok(!lock.includes("  brace-expansion@5.0.9:"));
});

await test("security updates preserve release quarantine, trust policy and existing audit exceptions", () => {
  assert.match(policy, /minimumReleaseAge: 10080/);
  assert.match(policy, /trustPolicy: no-downgrade/);
  assert.match(policy, /blockExoticSubdeps: true/);
  const audit = policy.slice(policy.indexOf("auditConfig:"));
  assert.deepEqual(audit.match(/GHSA-[a-z0-9-]+/g), ["GHSA-w3rx-r6r6-pgpr", "GHSA-5p2g-fcmc-qvqq"]);
});

await test("patched Express proxy resolution does not trust every IPv4 client through a mapped subnet", () => {
  const api = createRequire(new URL("apps/api-gateway/package.json", root));
  const platform = createRequire(api.resolve("@nestjs/platform-express"));
  const express = createRequire(platform.resolve("express"));
  /** @type {unknown} */
  const proxyModule = express("proxy-addr");
  const proxy =
    /** @type {{ compile: (subnet: string) => (address: string, hop: number) => boolean }} */ (
      proxyModule
    );
  const trust = proxy.compile("::ffff:10.0.0.0/8");
  assert.equal(trust("203.0.113.25", 0), false);
  const ordinary = proxy.compile("10.0.0.0/8");
  assert.equal(ordinary("10.1.2.3", 0), true);
  assert.equal(ordinary("203.0.113.25", 0), false);
});

await test("patched shell quoting rejects a line terminator after a comment token", () => {
  const mobile = createRequire(new URL("apps/client-mobile/package.json", root));
  const native = createRequire(mobile.resolve("react-native"));
  const devtools = createRequire(native.resolve("react-devtools-core"));
  /** @type {unknown} */
  const shellModule = devtools("shell-quote");
  const shell =
    /** @type {{ quote: (tokens: (string | { comment: string })[]) => string, parse: (text: string) => unknown[] }} */ (
      shellModule
    );
  for (const separator of ["\n", "\r", "\u2028", "\u2029"]) {
    assert.throws(
      () => shell.quote(["echo", "ok", { comment: "note" }, `value${separator}unexpected`]),
      TypeError,
    );
  }
  assert.deepEqual(shell.parse(shell.quote(["echo", "a b"])), ["echo", "a b"]);
});
