import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Fixture } from "./tontine-reduced-http.js";
import { statementContentHash } from "../../src/financial-document/wallet-statement-policy.js";
import type { WalletStatementService } from "../../src/financial-document/wallet-statement.service.js";
import { exerciseWalletStatementDownloadRace } from "./wallet-statement-download-race-http.js";
import { exerciseWalletStatementCalendar } from "./wallet-statement-calendar-http.js";
import { exerciseWalletStatementAbandonment } from "./wallet-statement-abandonment-http.js";

export async function exerciseWalletStatementHttp(
  f: Fixture,
  objects: Map<string, { bytes: Buffer; type: string; checksum: string }>,
  statements: WalletStatementService,
) {
  const { prisma, ledger, request } = f;
  const codes = ["statement.generate.self", "statement.read.self", "statement.export.self"];
  const owner = await f.actor("statement_owner", codes),
    outsider = await f.actor("statement_other", codes),
    password = await f.actor("statement_password", codes, false);
  const money = { currencyCode: "XOF", countryCode: "ML", environment: "SANDBOX" };
  const account = await prisma.ledgerAccount.create({
    data: {
      publicReference: "http_statement_account",
      ownerType: "USER",
      ownerId: owner.user.id,
      type: "LIABILITY",
      normalBalance: "CREDIT",
      ...money,
    },
  });
  const wallet = await prisma.wallet.create({
    data: {
      publicReference: "wal_http_statement",
      ownerType: "USER",
      ownerId: owner.user.id,
      ownerUserId: owner.user.id,
      type: "MAIN",
      status: "ACTIVE",
      verificationLevel: "VERIFIED",
      ledgerAccountId: account.id,
      ...money,
    },
  });
  await prisma.ledgerJournal.update({
    where: { code: "GENERAL" },
    data: { fractionalPostingEnabled: true },
  });
  const now = Date.now(),
    effectiveAt = new Date(now - 48 * 3600000).toISOString();
  const post = (suffix: string, amount: string) =>
    ledger.postTransaction(
      {
        journalCode: "GENERAL",
        precisionVersion: 2,
        ...money,
        type: "TEST_FUNDING",
        source: "ISOLATED_STATEMENT_TEST",
        description: "Synthetic statement funds",
        effectiveAt,
        idempotencyKey: `http-statement-${suffix}`,
        entries: [
          {
            accountId: f.fundingId,
            direction: "DEBIT",
            amount,
            fractionalAtoms: 5000,
            label: "Synthetic source",
          },
          {
            accountId: account.id,
            direction: "CREDIT",
            amount,
            fractionalAtoms: 5000,
            label: "Synthetic credit",
          },
        ],
      },
      owner.user.id,
    );
  await post("first", "50");
  const body = {
    requestKey: randomUUID(),
    periodStart: new Date(now - 72 * 3600000).toISOString(),
    periodEnd: new Date(now - 24 * 3600000).toISOString(),
  };
  const root = "/v1/financial-documents/me",
    path = `${root}/wallets/${wallet.id}/statements`;
  await request(path, null, 401, body);
  await request(path, password.token, 403, body);
  await request(path, f.stranger.token, 403, body);
  await request(path, outsider.token, 404, body);
  await request(path, owner.token, 400, { ...body, amount: "999" });
  const before = await prisma.ledgerTransaction.count();
  const [created, concurrent] = await Promise.all([
    request(path, owner.token, 201, body),
    request(path, owner.token, 201, body),
  ]);
  assert.equal(created.payload.publicReference, concurrent.payload.publicReference);
  assert.equal(created.payload.documentId, concurrent.payload.documentId);
  assert.ok(typeof created.payload.documentId === "string");
  const metadata = await request(`${root}/${created.payload.documentId}`, owner.token, 200);
  assert.equal(metadata.payload.publicReference, created.payload.publicReference);
  await request(`${root}/${created.payload.documentId}`, outsider.token, 404);
  assert.equal(created.payload.openingAtoms, "0");
  assert.equal(created.payload.closingAtoms, "505000");
  assert.equal(created.payload.officiallyIssued, false);
  assert.equal(created.payload.artifactArchived, false);
  assert.equal(created.response.headers.get("cache-control"), "private, no-store");
  assert.equal(await prisma.ledgerTransaction.count(), before);
  assert.ok(typeof created.payload.publicReference === "string");
  const reference = created.payload.publicReference,
    url = `${root}/wallet-statements/${reference}`;
  await request(path, owner.token, 409, {
    ...body,
    periodStart: new Date(now - 70 * 3600000).toISOString(),
  });
  await request(url, outsider.token, 404);
  await request(url + "/csv", outsider.token, 404);
  await request(url + "/pdf", outsider.token, 404);
  await request(url + "/pdf", password.token, 403);
  await request(url + "/pdf", f.stranger.token, 403);
  await request(url, password.token, 403);
  const download = async () => {
    const response = await fetch(f.base + url + "/csv", {
      headers: { authorization: `Bearer ${owner.token}` },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.match(response.headers.get("content-type") ?? "", /text\/csv/);
    assert.match(
      response.headers.get("content-disposition") ?? "",
      /^attachment; filename="mansa-wallet-fnd_[a-f0-9]{40}\.csv"$/,
    );
    return Buffer.from(await response.arrayBuffer());
  };
  const csv = await download();
  const downloadPdf = async () => {
    const response = await fetch(f.base + url + "/pdf", {
      headers: { authorization: `Bearer ${owner.token}` },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.match(response.headers.get("content-type") ?? "", /application\/pdf/);
    assert.match(
      response.headers.get("content-disposition") ?? "",
      /^attachment; filename="mansa-wallet-fnd_[a-f0-9]{40}\.pdf"$/,
    );
    return Buffer.from(await response.arrayBuffer());
  };
  const pdf = await downloadPdf();
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.match(csv.toString(), /50\.5/);
  const document = await prisma.financialDocument.findUniqueOrThrow({
    where: { publicReference: reference },
  });
  assert.equal(document.issuedAt, null);
  assert.equal(
    await prisma.financialDocumentVersion.count({ where: { documentId: document.id } }),
    0,
  );
  const audit = await prisma.financialDocumentAudit.findFirstOrThrow({
    where: { documentId: document.id, action: "wallet_statement.csv_downloaded" },
  });
  assert.ok(
    audit.details !== null && typeof audit.details === "object" && !Array.isArray(audit.details),
  );
  assert.equal(audit.details.contentHash, statementContentHash(csv));
  const pdfAudit = await prisma.financialDocumentAudit.findFirstOrThrow({
    where: { documentId: document.id, action: "wallet_statement.pdf_downloaded" },
  });
  assert.ok(
    pdfAudit.details !== null &&
      typeof pdfAudit.details === "object" &&
      !Array.isArray(pdfAudit.details),
  );
  assert.equal(pdfAudit.details.contentHash, statementContentHash(pdf));
  assert.equal(pdfAudit.details.templateVersion, "wallet-private-portrait-pdf-v4");
  await post("late", "0");
  assert.deepEqual(await download(), csv);
  assert.deepEqual(await downloadPdf(), pdf);
  const replay = await request(path, owner.token, 201, body);
  assert.equal(replay.payload.sourceSnapshotHash, created.payload.sourceSnapshotHash);
  const corrected = await request(path, owner.token, 201, { ...body, requestKey: randomUUID() });
  assert.equal(corrected.payload.closingAtoms, "510000");
  await assert.rejects(
    prisma.financialDocument.update({
      where: { id: document.id },
      data: { sourceSnapshotHash: "f".repeat(64) },
    }),
    /immutable/,
  );
  await assert.rejects(
    prisma.financialDocument.delete({ where: { id: document.id } }),
    /immutable/,
  );
  await assert.rejects(
    prisma.financialDocument.update({
      where: { id: document.id },
      data: { status: "AVAILABLE", issuedAt: new Date() },
    }),
    /archived artifact version/,
  );
  const archiveUrl = url + "/archive";
  await request(archiveUrl, null, 401, {});
  await request(archiveUrl, password.token, 403, {});
  await request(archiveUrl, f.stranger.token, 403, {});
  await request(archiveUrl, outsider.token, 404, {});
  const [archived, duplicate] = await Promise.all([
    request(archiveUrl, owner.token, 201, {}),
    request(archiveUrl, owner.token, 201, {}),
  ]);
  assert.deepEqual(archived.payload, duplicate.payload);
  assert.equal(archived.payload.artifactArchived, true);
  assert.equal(archived.payload.officiallyIssued, false);
  assert.equal(archived.payload.status, "GENERATING");
  assert.equal(archived.payload.artifactStorageKey, undefined);
  const versions = await prisma.financialDocumentVersion.findMany({
    where: { documentId: document.id },
  });
  assert.equal(versions.length, 1);
  const version = versions[0];
  assert.ok(version);
  assert.equal(version.templateVersion, "wallet-private-portrait-pdf-v4");
  assert.equal(version.reason, "PRIVATE_WALLET_PDF_ARCHIVE_V3");
  const archivedPdf = await downloadPdf();
  // V4 pins a single private presentation before and after archival.
  assert.deepEqual(archivedPdf, pdf);
  assert.equal(statementContentHash(archivedPdf), version.contentHash);
  assert.equal(BigInt(archivedPdf.length), version.artifactByteSize);
  assert.deepEqual(await downloadPdf(), archivedPdf);
  assert.deepEqual(await download(), csv);
  assert.equal((await request(url, owner.token, 200)).payload.artifactArchived, true);
  assert.equal((await request(path, owner.token, 201, body)).payload.artifactArchived, true);
  assert.equal(
    await prisma.financialDocumentAudit.count({
      where: { documentId: document.id, action: "wallet_statement.private_pdf_archived" },
    }),
    1,
  );
  for (const status of ["AVAILABLE", "ISSUED"] as const) {
    await assert.rejects(
      prisma.financialDocument.update({
        where: { id: document.id },
        data: { status, issuedAt: new Date() },
      }),
      /not official issuance/,
    );
  }
  await assert.rejects(
    prisma.financialDocumentVersion.update({
      where: { id: version.id },
      data: { contentHash: "f".repeat(64) },
    }),
    /immutable/,
  );
  await assert.rejects(
    prisma.financialDocumentVersion.delete({ where: { id: version.id } }),
    /immutable/,
  );
  const stored = objects.get(`/isolated-financial-fixture/${version.artifactStorageKey}`);
  assert.ok(stored);
  const original = stored.bytes;
  const downloadsBeforeCorruption = await prisma.financialDocumentAudit.count({
    where: { documentId: document.id, action: "wallet_statement.pdf_downloaded" },
  });
  stored.bytes = Buffer.from(original);
  stored.bytes[10] = (stored.bytes[10] ?? 0) ^ 1;
  await request(url + "/pdf", owner.token, 503);
  await request(archiveUrl, owner.token, 503, {});
  assert.equal(
    await prisma.financialDocumentAudit.count({
      where: { documentId: document.id, action: "wallet_statement.pdf_downloaded" },
    }),
    downloadsBeforeCorruption,
  );
  assert.equal(
    await prisma.financialDocumentVersion.count({ where: { documentId: document.id } }),
    1,
  );
  stored.bytes = original;
  assert.deepEqual(await downloadPdf(), archivedPdf);
  assert.deepEqual((await request(archiveUrl, owner.token, 201, {})).payload, archived.payload);
  // Storage success followed by DB rollback must not report an archived version.
  // Keep the deterministic object: deleting it could race a successful retry.
  await prisma.$executeRaw`CREATE FUNCTION fail_private_archive_audit_fixture() RETURNS trigger AS $$ BEGIN IF NEW.action='wallet_statement.private_pdf_archived' THEN RAISE EXCEPTION 'isolated audit failure'; END IF; RETURN NEW; END; $$ LANGUAGE plpgsql`;
  await prisma.$executeRaw`CREATE TRIGGER fail_private_archive_audit_fixture BEFORE INSERT ON financial_document_audit FOR EACH ROW EXECUTE FUNCTION fail_private_archive_audit_fixture()`;
  const correctedId = String(corrected.payload.documentId);
  const correctedArchive = `${root}/wallet-statements/${String(corrected.payload.publicReference)}/archive`;
  const objectsBeforeFailure = objects.size;
  try {
    await request(correctedArchive, owner.token, 500, {});
    assert.equal(
      await prisma.financialDocumentVersion.count({ where: { documentId: correctedId } }),
      0,
    );
    assert.equal(objects.size, objectsBeforeFailure + 1);
  } finally {
    await prisma.$executeRaw`DROP TRIGGER fail_private_archive_audit_fixture ON financial_document_audit`;
    await prisma.$executeRaw`DROP FUNCTION fail_private_archive_audit_fixture()`;
  }
  await request(correctedArchive, owner.token, 201, {});
  assert.equal(objects.size, objectsBeforeFailure + 1);
  assert.equal(
    await prisma.financialDocumentVersion.count({ where: { documentId: correctedId } }),
    1,
  );
  await prisma.financialDocument.update({
    where: { id: document.id },
    data: { status: "VOIDED", voidedAt: new Date() },
  });
  await request(url + "/csv", owner.token, 404);
  await request(url + "/pdf", owner.token, 404);
  await request(archiveUrl, owner.token, 404, {});
  await exerciseWalletStatementDownloadRace(f, statements, owner.token, path, body);
  await exerciseWalletStatementAbandonment(
    f,
    wallet.id,
    owner.token,
    outsider.token,
    password.token,
    body,
  );
  await exerciseWalletStatementCalendar(f, wallet.id, owner.token, outsider.token);
  await prisma.ledgerJournal.update({
    where: { code: "GENERAL" },
    data: { fractionalPostingEnabled: false },
  });
}
