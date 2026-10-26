import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);
const destination = new URL(
  "../docs/implementation/client-closure-source-index.json",
  import.meta.url,
);
/** @param {string[]} args */
function git(args) {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}
/** @param {string} value */
const hash = (value) => createHash("sha256").update(value).digest("hex");

/** Partition all lines, including prose/tables/lists. Headings are anchors, NOT verified requirements.
 * @param {string} content
 */
export function sectionAnchors(content) {
  const lines = content.split("\n");
  /** @type {{line:number,title:string}[]} */
  const headings = [];
  let fence = "",
    fenceLength = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker !== undefined) {
      if (fence === "") {
        fence = marker[0] ?? "";
        fenceLength = marker.length;
      } else if (marker.startsWith(fence) && marker.length >= fenceLength) fence = "";
      continue;
    }
    if (fence !== "") continue;
    const atx = /^ {0,3}#{1,6}\s+(.+?)(?:\s+#+)?\s*$/.exec(line)?.[1];
    if (atx !== undefined) headings.push({ line: i + 1, title: atx });
    else if (
      i > 0 &&
      /^ {0,3}(=+|-+)\s*$/.test(line) &&
      (lines[i - 1] ?? "").trim() !== "" &&
      !/^\s*[#|>]/.test(lines[i - 1] ?? "")
    )
      headings.push({ line: i, title: (lines[i - 1] ?? "").trim() });
  }
  if (headings[0]?.line !== 1)
    headings.unshift({ line: 1, title: "Préambule / document sans titre" });
  return headings.map((heading, index) => {
    const end = (headings[index + 1]?.line ?? lines.length + 1) - 1;
    return {
      startLine: heading.line,
      endLine: end,
      title: heading.title,
      contentHash: hash(lines.slice(heading.line - 1, end).join("\n")),
    };
  });
}

/** No keyword-based exclusion: every tracked Markdown document from main is retained.
 * @param {string} ref
 */
export function inventory(ref = "origin/main") {
  const commit = git(["rev-parse", "--verify", `${ref}^{commit}`]).trim();
  const entries = git(["ls-tree", "-rz", commit])
    .split("\0")
    .filter(Boolean)
    .map((row) => {
      const tab = row.indexOf("\t"),
        metadata = row.slice(0, tab).split(" ");
      return { path: row.slice(tab + 1), blob: metadata[2] ?? "", type: metadata[1] ?? "" };
    });
  const documents = entries
    .filter((entry) => entry.type === "blob" && /\.md$/i.test(entry.path))
    .map((entry) => {
      const content = git(["cat-file", "blob", entry.blob]);
      return {
        path: entry.path,
        blob: entry.blob,
        contentHash: hash(content),
        status: "NOT_REVIEWED",
        scope: "TO_CLASSIFY",
        anchors: sectionAnchors(content),
      };
    });
  return {
    version: 1,
    reference: commit,
    sourceRef: ref,
    meaning:
      "Source coverage only. NOT functional completion, semantic assimilation or a percentage.",
    trackedFileCount: entries.length,
    nonMarkdown: entries.filter((entry) => !(entry.type === "blob" && /\.md$/i.test(entry.path))),
    documentCount: documents.length,
    anchorCount: documents.reduce((total, document) => total + document.anchors.length, 0),
    documents,
  };
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv[2];
  if (mode !== "--write" && mode !== "--check")
    throw Error("Use --write or --check; output path is fixed.");
  const result = inventory();
  const content = `${JSON.stringify(result, null, 2)}\n`;
  if (mode === "--write") writeFileSync(destination, content);
  else if (readFileSync(destination, "utf8") !== content)
    throw Error("Main changed: refresh the source index and re-review changed anchors.");
  process.stdout.write(
    `${String(result.documentCount)} documents, ${String(result.anchorCount)} anchors; all remain explicitly unreviewed.\n`,
  );
}
