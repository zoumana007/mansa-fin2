import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
import type { WalletStatementService } from "../../src/financial-document/wallet-statement.service.js";
import { statementContentHash } from "../../src/financial-document/wallet-statement-policy.js";

function gate() {
  let release: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    release = resolve;
  });
  return {
    promise,
    release: () => {
      if (release === undefined) throw new Error("Gate not initialized");
      release();
    },
  };
}

/** Pause only a source read, not storage/Prisma: force the real HTTP race deterministically. */
export async function exerciseWalletStatementDownloadRace(
  f: Fixture,
  statements: WalletStatementService,
  token: string,
  createPath: string,
  period: { periodStart: string; periodEnd: string },
) {
  const created = await f.request(createPath, token, 201, { ...period, requestKey: randomUUID() });
  assert.ok(typeof created.payload.publicReference === "string");
  assert.ok(typeof created.payload.documentId === "string");
  const reference = created.payload.publicReference,
    documentId = created.payload.documentId;
  const path = `/v1/financial-documents/me/wallet-statements/${reference}`;
  const captured = gate(),
    resume = gate();
  const original = statements.privateArchiveSource.bind(statements);
  let intercepted = false;
  statements.privateArchiveSource = async function (actor, currentReference, database) {
    const source = await original(actor, currentReference, database);
    if (!intercepted && currentReference === reference && database === undefined) {
      intercepted = true;
      assert.equal(source.document.versions.length, 0);
      captured.release();
      await resume.promise;
    }
    return source;
  };
  const pending = fetch(f.base + path + "/pdf", {
    headers: { authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  try {
    await Promise.race([
      captured.promise,
      pending.then(() => {
        throw new Error("PDF completed before source interception");
      }),
    ]);
    const archived = await f.request(path + "/archive", token, 201, {});
    assert.equal(archived.payload.artifactArchived, true);
    resume.release();
    const response = await pending;
    assert.equal(response.status, 200);
    const bytes = Buffer.from(await response.arrayBuffer());
    const version = await f.prisma.financialDocumentVersion.findFirstOrThrow({
      where: { documentId },
    });
    assert.equal(statementContentHash(bytes), version.contentHash);
    const audits = await f.prisma.financialDocumentAudit.findMany({
      where: { documentId, action: "wallet_statement.pdf_downloaded" },
    });
    assert.equal(audits.length, 1);
    const details = audits[0]?.details;
    assert.ok(details && typeof details === "object" && !Array.isArray(details));
    assert.equal(details.templateVersion, "wallet-private-portrait-pdf-v4");
    assert.equal(details.artifactArchived, true);
  } finally {
    resume.release();
    statements.privateArchiveSource = original;
    // Always settle the request before allowing the fixture to close its server.
    await pending.catch(() => undefined);
  }
}
