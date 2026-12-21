import assert from "node:assert/strict";
import { readFileSync, realpathSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

void test("legacy native index.bundle forwards to the one canonical mobile entry", () => {
  const text = readFileSync(new URL("../index.js", import.meta.url), "utf8");
  const source = ts.createSourceFile(
    "index.js",
    text,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.JS,
  );
  assert.equal(source.statements.length, 1);
  const statement = source.statements[0];
  assert.ok(statement && ts.isImportDeclaration(statement));
  assert.equal(statement.importClause, undefined);
  assert.ok(ts.isStringLiteral(statement.moduleSpecifier));
  assert.equal(statement.moduleSpecifier.text, "./apps/client-mobile/index");
  const mobile = readFileSync(new URL("../apps/client-mobile/index.ts", import.meta.url), "utf8");
  assert.match(mobile, /registerRootComponent\(App\)/);
});

void test("Metro includes the legacy root for HTTP and HMR without crawling archived worktrees", async () => {
  const { default: config } = await import("../apps/client-mobile/metro.config.mjs");
  const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
  assert.ok(config.watchFolders.includes(root));
  assert.ok(config.watchFolders.includes(`${root}/apps/client-mobile`));
  assert.ok(
    config.resolver.blockList.some((pattern) =>
      pattern.test(`${root}/.kilo/worktrees/old/apps/client-mobile/index.ts`),
    ),
  );
  assert.ok(
    config.resolver.blockList.some((pattern) => pattern.test(`${root}/.git/objects/example`)),
  );
});
