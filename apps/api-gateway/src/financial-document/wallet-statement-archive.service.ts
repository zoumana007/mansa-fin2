import { ConflictException, Injectable } from "@nestjs/common";
import { PrismaService } from "../database/prisma.service.js";
import { withSerializationRetry } from "../database/serialization-retry.js";
import { FinancialDocumentStorageService } from "./financial-document-storage.service.js";
import { WalletStatementService } from "./wallet-statement.service.js";
import {
  renderArchiveReadyWalletStatementPdf,
  renderCalendarWalletStatementPdf,
} from "./wallet-statement-pdf.js";
import { statementContentHash } from "./wallet-statement-policy.js";
import { renderPortraitWalletStatementPdf } from "./wallet-statement-portrait-pdf.js";
import {
  renderRefinedWalletStatementPdf,
  WALLET_REFINED_PDF_TEMPLATE,
} from "./wallet-statement-refined-pdf.js";
import {
  walletArchivePresentation,
  validateWalletArchiveVersion,
  walletArchiveKey,
} from "./wallet-statement-archive-policy.js";

@Injectable()
export class WalletStatementArchiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly statements: WalletStatementService,
    private readonly storage: FinancialDocumentStorageService,
  ) {}

  async archive(actor: string, reference: string) {
    const source = await this.statements.privateArchiveSource(actor, reference);
    const { templateVersion, reason } = walletArchivePresentation(source.snapshot);
    const schema = await this.prisma.$queryRaw<
      { available: boolean }[]
    >`SELECT to_regprocedure('public.protect_private_wallet_pdf_version()') IS NOT NULL AS available`;
    if (schema.length !== 1 || schema[0]?.available !== true)
      throw new ConflictException("Private archive migration required");
    const existing = source.document.versions[0];
    // A replay verifies the immutable stored version, not a new renderer invocation.
    const bytes =
      existing === undefined
        ? await (
            source.snapshot.pdfPresentation === WALLET_REFINED_PDF_TEMPLATE
              ? renderRefinedWalletStatementPdf
              : source.snapshot.pdfPresentation !== undefined
                ? renderPortraitWalletStatementPdf
                : source.snapshot.templateVersion === "wallet-csv-v2"
                  ? renderCalendarWalletStatementPdf
                  : renderArchiveReadyWalletStatementPdf
          )(source.snapshot, source.document.sourceSnapshotHash ?? "", reference)
        : await this.storage.readVerifiedObject(
            existing.artifactStorageKey,
            validateWalletArchiveVersion(
              existing,
              source.document.id,
              source.snapshot.capturedAt,
              templateVersion,
            ),
          );
    const contentHash = statementContentHash(bytes);
    const storageKey = walletArchiveKey(source.document.id, contentHash, templateVersion);
    // No DB transaction is held across an external storage request.
    if (existing === undefined)
      await this.storage.writeImmutableObject(storageKey, bytes, "application/pdf");
    return withSerializationRetry(() =>
      this.prisma.$transaction(
        async (database) => {
          // Serialize finalization AND lifecycle changes on the parent row.
          await database.$queryRaw`SELECT id FROM financial_documents WHERE id=${source.document.id}::uuid FOR UPDATE`;
          const current = await this.statements.privateArchiveSource(actor, reference, database);
          if (
            current.document.id !== source.document.id ||
            current.document.sourceSnapshotHash !== source.document.sourceSnapshotHash
          )
            throw new ConflictException("Private archive source changed");
          let version = await database.financialDocumentVersion.findUnique({
            where: {
              documentId_versionNumber: { documentId: source.document.id, versionNumber: 1 },
            },
          });
          if (version === null) {
            version = await database.financialDocumentVersion.create({
              data: {
                documentId: source.document.id,
                versionNumber: 1,
                templateVersion,
                locale: "fr-FR",
                contentHash,
                artifactStorageKey: storageKey,
                artifactContentType: "application/pdf",
                artifactByteSize: BigInt(bytes.length),
                generatedAt: new Date(source.snapshot.capturedAt),
                reason,
              },
            });
            await database.financialDocumentAudit.create({
              data: {
                documentId: source.document.id,
                actorUserId: actor,
                action: "wallet_statement.private_pdf_archived",
                details: {
                  contentHash,
                  byteSize: bytes.length,
                  templateVersion,
                  sourceSnapshotHash: source.document.sourceSnapshotHash,
                },
              },
            });
          }
          const checked = validateWalletArchiveVersion(
            version,
            source.document.id,
            source.snapshot.capturedAt,
            templateVersion,
          );
          if (checked.contentHash !== contentHash || checked.byteSize !== bytes.length)
            throw new ConflictException("Private archive version differs");
          return {
            documentId: source.document.id,
            publicReference: reference,
            versionNumber: 1,
            templateVersion,
            contentHash,
            byteSize: bytes.length,
            artifactArchived: true,
            officiallyIssued: false,
            status: "GENERATING",
          };
        },
        { timeout: 15000 },
      ),
    );
  }

  async pdf(actor: string, reference: string) {
    let source = await this.statements.privateArchiveSource(actor, reference);
    if (source.document.versions.length === 0) {
      const transient = await this.statements.pdf(actor, reference);
      if (transient !== null) return transient;
      // Archival won the row lock: never return the old v1 PDF or silently retry it.
      source = await this.statements.privateArchiveSource(actor, reference);
    }
    const version = source.document.versions[0];
    if (version === undefined) throw new ConflictException("Private archive version disappeared");
    const expected = validateWalletArchiveVersion(
      version,
      source.document.id,
      source.snapshot.capturedAt,
      walletArchivePresentation(source.snapshot).templateVersion,
    );
    const bytes = await this.storage.readVerifiedObject(version.artifactStorageKey, expected);
    await this.prisma.$transaction(async (database) => {
      await database.$queryRaw`SELECT id FROM financial_documents WHERE id=${source.document.id}::uuid FOR UPDATE`;
      const current = await this.statements.privateArchiveSource(actor, reference, database);
      const active = current.document.versions[0];
      if (
        active === undefined ||
        current.document.id !== source.document.id ||
        active.id !== version.id
      )
        throw new ConflictException("Private archive version changed");
      const checked = validateWalletArchiveVersion(
        active,
        current.document.id,
        current.snapshot.capturedAt,
        walletArchivePresentation(current.snapshot).templateVersion,
      );
      if (checked.contentHash !== expected.contentHash || checked.byteSize !== bytes.length)
        throw new ConflictException("Private archive version changed");
      await database.financialDocumentAudit.create({
        data: {
          documentId: source.document.id,
          actorUserId: actor,
          action: "wallet_statement.pdf_downloaded",
          details: {
            contentHash: expected.contentHash,
            byteSize: bytes.length,
            templateVersion: version.templateVersion,
            artifactArchived: true,
            sourceSnapshotHash: source.document.sourceSnapshotHash,
          },
        },
      });
    });
    return { bytes, fileName: `mansa-wallet-${reference}.pdf` };
  }
}
