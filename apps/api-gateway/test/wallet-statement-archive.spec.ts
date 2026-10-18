import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { WalletStatementArchiveService } from "../src/financial-document/wallet-statement-archive.service.js";
import { WalletStatementController } from "../src/financial-document/wallet-statement.controller.js";
import { REQUIRED_PERMISSIONS_KEY } from "../src/security/access.decorators.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import type { WalletStatementService } from "../src/financial-document/wallet-statement.service.js";
import type { FinancialDocumentStorageService } from "../src/financial-document/financial-document-storage.service.js";
import { statementHash } from "../src/financial-document/wallet-statement-policy.js";
import { walletStatementFixture } from "./support/wallet-statement-fixture.js";
import {
  PRIVATE_WALLET_ARCHIVE_REASON,
  validateWalletArchiveVersion,
  walletArchiveKey,
} from "../src/financial-document/wallet-statement-archive-policy.js";

function fixture() {
  const snapshot = walletStatementFixture(0);
  const source = {
    snapshot,
    document: {
      id: "11111111-1111-4111-8111-111111111111",
      sourceSnapshotHash: statementHash(snapshot),
      versions: [],
    },
  };
  let reads = 0,
    writes = 0,
    transactions = 0;
  let migrated = true,
    failWrite = false,
    revokeAfterWrite = false;
  const statements = {
    privateArchiveSource: () => {
      reads++;
      if (revokeAfterWrite && writes > 0) throw new Error("Document revoked");
      return Promise.resolve(source);
    },
  };
  const storage = {
    writeImmutableObject: () => {
      writes++;
      if (failWrite) throw new Error("Storage unavailable");
      return Promise.resolve({});
    },
  };
  const database = {
    $queryRaw: () => Promise.resolve([]),
    financialDocumentVersion: {
      findUnique: () => {
        throw new Error("Must not finalize");
      },
    },
  };
  const prisma = {
    $queryRaw: () => Promise.resolve([{ available: migrated }]),
    $transaction: async (callback: (client: typeof database) => Promise<unknown>) => {
      transactions++;
      return callback(database);
    },
  };
  return {
    service: new WalletStatementArchiveService(
      prisma as unknown as PrismaService,
      statements as unknown as WalletStatementService,
      storage as unknown as FinancialDocumentStorageService,
    ),
    setMigrated: (v: boolean) => {
      migrated = v;
    },
    setFailWrite: () => {
      failWrite = true;
    },
    setRevoked: () => {
      revokeAfterWrite = true;
    },
    counts: () => ({ reads, writes, transactions }),
  };
}

void test("archive requires both self permissions, not export alone", () => {
  assert.deepEqual(
    Reflect.getMetadata(
      REQUIRED_PERMISSIONS_KEY,
      Reflect.get(WalletStatementController.prototype, "archive"),
    ),
    ["statement.generate.self", "statement.export.self"],
  );
});

void test("private version validation refuses wrong scope, format, identity, size and capture date", () => {
  const documentId = "11111111-1111-4111-8111-111111111111",
    hash = "a".repeat(64),
    capturedAt = "2026-01-01T00:00:00.000Z";
  const version = {
    documentId,
    versionNumber: 1,
    templateVersion: "wallet-private-pdf-v2",
    locale: "fr-FR",
    contentHash: hash,
    artifactStorageKey: walletArchiveKey(documentId, hash),
    artifactContentType: "application/pdf",
    artifactByteSize: 100n,
    generatedAt: new Date(capturedAt),
    reason: PRIVATE_WALLET_ARCHIVE_REASON,
  };
  assert.deepEqual(validateWalletArchiveVersion(version, documentId, capturedAt), {
    contentHash: hash,
    contentType: "application/pdf",
    byteSize: 100,
  });
  for (const patch of [
    { documentId: "22222222-2222-4222-8222-222222222222" },
    { versionNumber: 2 },
    { templateVersion: "wallet-pdf-v1" },
    { locale: "en-US" },
    { reason: null },
    { artifactContentType: "text/csv" },
    { artifactByteSize: 0n },
    { artifactByteSize: 33554433n },
    { generatedAt: new Date("2026-01-02T00:00:00.000Z") },
    { artifactStorageKey: "../other.pdf" },
    { contentHash: "b".repeat(64) },
  ]) {
    assert.throws(() =>
      validateWalletArchiveVersion({ ...version, ...patch }, documentId, capturedAt),
    );
  }
  assert.throws(() => walletArchiveKey("-".repeat(36), hash));
  assert.throws(() => walletArchiveKey(documentId, "INVALID"));
});
void test("missing archive migration rejects before any external write", async () => {
  const f = fixture();
  f.setMigrated(false);
  await assert.rejects(f.service.archive("actor", `fnd_${"a".repeat(40)}`), /migration required/);
  assert.deepEqual(f.counts(), { reads: 1, writes: 0, transactions: 0 });
});
void test("failed object storage cannot create a version or finalization transaction", async () => {
  const f = fixture();
  f.setFailWrite();
  await assert.rejects(f.service.archive("actor", `fnd_${"a".repeat(40)}`), /Storage unavailable/);
  assert.deepEqual(f.counts(), { reads: 1, writes: 1, transactions: 0 });
});
void test("revocation after storage is rechecked under the row lock before any version is created", async () => {
  const f = fixture();
  f.setRevoked();
  await assert.rejects(f.service.archive("actor", `fnd_${"a".repeat(40)}`), /Document revoked/);
  assert.deepEqual(f.counts(), { reads: 2, writes: 1, transactions: 1 });
});
