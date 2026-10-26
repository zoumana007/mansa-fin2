import assert from "node:assert/strict";
import test from "node:test";
import { inventory, sectionAnchors } from "../scripts/client-closure-inventory.mjs";

void test("all lines survive heading, prose, list and fenced example indexing", () => {
  const content =
    "Introduction\n# One\n- mandatory detail\n```md\n# not a section\n```\n## Two\n| Detail | Rule |\n";
  const anchors = sectionAnchors(content);
  assert.equal(anchors.length, 3);
  assert.equal(anchors[0]?.startLine, 1);
  for (let i = 1; i < anchors.length; i++)
    assert.equal(anchors[i]?.startLine, (anchors[i - 1]?.endLine ?? 0) + 1);
  assert.equal(anchors.at(-1)?.endLine, content.split("\n").length);
  assert.notEqual(
    anchors[1]?.contentHash,
    sectionAnchors(content.replace("mandatory detail", "changed detail"))[1]?.contentHash,
  );
});
void test("main inventory keeps every tracked source without assigning automatic completion", () => {
  const result = inventory();
  assert.equal(result.trackedFileCount, result.documentCount + result.nonMarkdown.length);
  assert.ok(result.documents.some((entry) => entry.path.includes("42-application-client")));
  assert.ok(result.documents.some((entry) => entry.path.includes("82-referentiel")));
  assert.ok(
    result.documents.every(
      (entry) => entry.status === "NOT_REVIEWED" && entry.scope === "TO_CLASSIFY",
    ),
  );
  assert.equal(new Set(result.documents.map((entry) => entry.path)).size, result.documentCount);
});
