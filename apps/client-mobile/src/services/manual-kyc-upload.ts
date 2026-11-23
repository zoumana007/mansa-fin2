import type { ClientSession } from "../api/client-session";
import {
  confirmManualKycDocument,
  manualKycContentTypes,
  manualKycMaxBytes,
  prepareManualKycDocument,
  type ManualKycKind,
} from "../api/kyc";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import type { PrivateDocumentSelection } from "./private-document-file";

export function validateKycFile(file: PrivateDocumentSelection) {
  if (
    !manualKycContentTypes.some((type) => type === file.contentType) ||
    !Number.isSafeInteger(file.byteSize) ||
    file.byteSize < 1 ||
    file.byteSize > manualKycMaxBytes
  )
    throw new Error("Choisissez un PDF, JPEG ou PNG de 10 Mo maximum.");
}

export async function uploadManualKycDocument(
  session: ClientSession,
  kind: ManualKycKind,
  file: PrivateDocumentSelection,
  dependencies: {
    digest: (bytes: Uint8Array<ArrayBuffer>) => Promise<string>;
    current: () => boolean;
    api?: typeof fetch;
    upload?: typeof fetch;
  },
) {
  try {
    validateKycFile(file);
    if (!dependencies.current()) return;
    const bytes = await file.read();
    if (bytes.byteLength !== file.byteSize)
      throw new Error("Le fichier a changé. Sélectionnez-le à nouveau.");
    const contentHash = await dependencies.digest(bytes);
    if (!/^[a-f0-9]{64}$/.test(contentHash)) throw new Error("Impossible de vérifier la pièce.");
    if (!dependencies.current()) return;
    const metadata = { contentType: file.contentType, contentHash, byteSize: bytes.byteLength };
    const prepared = await prepareManualKycDocument(
      session,
      { kind, ...metadata },
      dependencies.api,
    );
    if (prepared.status === "CAPTURED" || !dependencies.current()) return;
    try {
      const send = dependencies.upload ?? fetch;
      await withDocumentRequestDeadline((signal) =>
        send(prepared.uploadUrl, {
          signal,
          method: "PUT",
          headers: prepared.headers,
          body: bytes.buffer,
          redirect: "error",
          credentials: "omit",
        }),
      );
    } catch {
      // A lost response can follow a completed transfer. Server verification resolves it.
    }
    if (dependencies.current()) {
      await confirmManualKycDocument(session, prepared.documentId, metadata, dependencies.api);
    }
  } finally {
    await file.dispose();
  }
}
