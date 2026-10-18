import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { WalletStatementService } from "../src/financial-document/wallet-statement.service.js";
import { WalletStatementArchiveService } from "../src/financial-document/wallet-statement-archive.service.js";
import type { FinancialDocumentStorageService } from "../src/financial-document/financial-document-storage.service.js";
import type { PrismaService } from "../src/database/prisma.service.js";
import {
  statementContentHash,
  statementHash,
} from "../src/financial-document/wallet-statement-policy.js";
import {
  PRIVATE_WALLET_ARCHIVE_REASON,
  walletArchiveKey,
} from "../src/financial-document/wallet-statement-archive-policy.js";
import { walletStatementFixture } from "./support/wallet-statement-fixture.js";

const reference = `fnd_${"a".repeat(40)}`;
function data() {
  const snapshot = walletStatementFixture(0);
  const bytes = Buffer.from("%PDF-private-fixture");
  const id = "11111111-1111-4111-8111-111111111111";
  const version = {
    id: "22222222-2222-4222-8222-222222222222",
    documentId: id,
    versionNumber: 1,
    templateVersion: "wallet-private-pdf-v2",
    locale: "fr-FR",
    contentHash: statementContentHash(bytes),
    artifactStorageKey: walletArchiveKey(id, statementContentHash(bytes)),
    artifactContentType: "application/pdf",
    artifactByteSize: BigInt(bytes.length),
    generatedAt: new Date(snapshot.capturedAt),
    reason: PRIVATE_WALLET_ARCHIVE_REASON,
  };
  const document = {
    id,
    publicReference: reference,
    sourceSnapshot: snapshot,
    sourceSnapshotHash: statementHash(snapshot),
    walletId: snapshot.walletId,
    countryCode: snapshot.countryCode,
    currencyCode: snapshot.currencyCode,
    periodStart: new Date(snapshot.periodStart),
    periodEnd: new Date(snapshot.periodEnd),
    versions: [version],
  };
  return { snapshot, document, bytes, version };
}

function selection(mode: "transient" | "archived" | "revoked") {
  const f = data();
  let reads = 0,
    locks = 0,
    audits = 0;
  let isolation: unknown;
  const database = {
    $queryRaw: (sql: TemplateStringsArray) => {
      if (sql.join("").includes("FOR UPDATE")) locks++;
      return Promise.resolve([{ available: true }]);
    },
    financialDocument: {
      findFirst: () => {
        reads++;
        if (mode === "revoked" && reads === 2) return Promise.resolve(null);
        return Promise.resolve({
          ...f.document,
          versions: reads === 2 && mode === "archived" ? [f.version] : [],
        });
      },
    },
    financialDocumentAudit: {
      create: () => {
        audits++;
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    $transaction: (
      callback: (client: typeof database) => Promise<unknown>,
      options: { isolationLevel: string },
    ) => {
      isolation = options.isolationLevel;
      return callback(database);
    },
  };
  return {
    service: new WalletStatementService(prisma as unknown as PrismaService),
    actor: f.snapshot.userId,
    counts: () => ({ reads, locks, audits, isolation }),
  };
}

void test("transient PDF selects and audits v1 while holding the lifecycle row lock", async () => {
  const f = selection("transient");
  const result = await f.service.pdf(f.actor, reference);
  assert.ok(result);
  assert.equal(result.bytes.subarray(0, 5).toString(), "%PDF-");
  assert.deepEqual(f.counts(), { reads: 2, locks: 1, audits: 1, isolation: "ReadCommitted" });
});
void test("archive committed before PDF selection wins: no transient bytes or download audit", async () => {
  const f = selection("archived");
  assert.equal(await f.service.pdf(f.actor, reference), null);
  assert.deepEqual(f.counts(), { reads: 2, locks: 1, audits: 0, isolation: "ReadCommitted" });
});
void test("revocation committed before PDF selection prevents rendering and auditing", async () => {
  const f = selection("revoked");
  await assert.rejects(f.service.pdf(f.actor, reference), /not found/);
  assert.deepEqual(f.counts(), { reads: 2, locks: 1, audits: 0, isolation: "ReadCommitted" });
});
void test("CSV retains its repeatable snapshot without taking a PDF lifecycle lock", async () => {
  const f = selection("transient");
  const result = await f.service.csv(f.actor, reference);
  assert.ok(result.bytes.length > 0);
  assert.deepEqual(f.counts(), { reads: 1, locks: 0, audits: 1, isolation: "RepeatableRead" });
});

function archivedFlow(mode: "normal" | "revoked" | "replaced" | "storage-failure") {
  const f = data();
  let reads = 0,
    storageReads = 0,
    writes = 0,
    audits = 0,
    transactions = 0,
    insideTransaction = false;
  const statements = {
    privateArchiveSource: () => {
      reads++;
      if (mode === "revoked" && insideTransaction) throw new Error("Document revoked");
      return Promise.resolve({
        snapshot: f.snapshot,
        document: {
          ...f.document,
          versions:
            mode === "replaced" && insideTransaction
              ? [{ ...f.version, id: "changed" }]
              : [f.version],
        },
      });
    },
    pdf: () => {
      throw new Error("Archived PDF must never fall back");
    },
  };
  const storage = {
    readVerifiedObject: () => {
      assert.equal(insideTransaction, false);
      storageReads++;
      if (mode === "storage-failure") throw new Error("Storage unavailable");
      return Promise.resolve(f.bytes);
    },
    writeImmutableObject: () => {
      writes++;
      throw new Error("A replay must not PUT or regenerate");
    },
  };
  const database = {
    $queryRaw: () => Promise.resolve([]),
    financialDocumentVersion: { findUnique: () => Promise.resolve(f.version) },
    financialDocumentAudit: {
      create: () => {
        audits++;
        return Promise.resolve({});
      },
    },
  };
  const prisma = {
    $queryRaw: () => Promise.resolve([{ available: true }]),
    $transaction: async (callback: (client: typeof database) => Promise<unknown>) => {
      transactions++;
      insideTransaction = true;
      try {
        return await callback(database);
      } finally {
        insideTransaction = false;
      }
    },
  };
  return {
    service: new WalletStatementArchiveService(
      prisma as unknown as PrismaService,
      statements as unknown as WalletStatementService,
      storage as unknown as FinancialDocumentStorageService,
    ),
    bytes: f.bytes,
    counts: () => ({ reads, storageReads, writes, audits, transactions }),
  };
}
void test("archival replay verifies existing bytes outside the transaction without PUT or duplicate audit", async () => {
  const f = archivedFlow("normal");
  const result = await f.service.archive("actor", reference);
  assert.equal(result.artifactArchived, true);
  assert.equal(result.officiallyIssued, false);
  assert.deepEqual(f.counts(), {
    reads: 2,
    storageReads: 1,
    writes: 0,
    audits: 0,
    transactions: 1,
  });
});
void test("archived download audits only after verified storage and final lifecycle check", async () => {
  const f = archivedFlow("normal");
  assert.deepEqual((await f.service.pdf("actor", reference)).bytes, f.bytes);
  assert.deepEqual(f.counts(), {
    reads: 2,
    storageReads: 1,
    writes: 0,
    audits: 1,
    transactions: 1,
  });
});
void test("revoked or substituted archive cannot return verified bytes or emit a success audit", async () => {
  for (const mode of ["revoked", "replaced"] as const) {
    const f = archivedFlow(mode);
    await assert.rejects(f.service.pdf("actor", reference));
    assert.deepEqual(f.counts(), {
      reads: 2,
      storageReads: 1,
      writes: 0,
      audits: 0,
      transactions: 1,
    });
  }
});
void test("storage failure never falls back, finalizes a replay or claims a download", async () => {
  for (const method of ["pdf", "archive"] as const) {
    const f = archivedFlow("storage-failure");
    await assert.rejects(f.service[method]("actor", reference), /Storage unavailable/);
    assert.deepEqual(f.counts(), {
      reads: 1,
      storageReads: 1,
      writes: 0,
      audits: 0,
      transactions: 0,
    });
  }
});
