import type { ClientSession } from "../api/client-session";
import {
  attachClientTontineMemberIncidentEvidence,
  confirmClientTontineIncidentUpload,
  listClientTontineMemberIncidentEvidence,
  prepareClientTontineIncidentUpload,
} from "../api/tontines";

export const incidentDocumentTypes = ["application/pdf", "image/jpeg", "image/png"] as const;
export const incidentDocumentMaxBytes = 10 * 1024 * 1024;
export interface IncidentDocumentSelection {
  name: string;
  contentType: string;
  byteSize: number;
  read: () => Promise<Uint8Array<ArrayBuffer>>;
  dispose: () => Promise<void>;
}
export function validateIncidentSelection(file: IncidentDocumentSelection) {
  if (
    !incidentDocumentTypes.some((type) => type === file.contentType) ||
    !Number.isSafeInteger(file.byteSize) ||
    file.byteSize < 1 ||
    file.byteSize > incidentDocumentMaxBytes
  )
    throw new Error("Choisissez un PDF, JPEG ou PNG de 10 Mo maximum.");
}
/** Storage requests deliberately carry no Mansa session or original filename. */
export async function submitIncidentDocument(
  session: ClientSession,
  group: string,
  incident: string,
  file: IncidentDocumentSelection,
  dependencies: {
    digest: (bytes: Uint8Array<ArrayBuffer>) => Promise<string>;
    upload: typeof fetch;
  },
  description?: string,
) {
  try {
    validateIncidentSelection(file);
    const note = description?.trim();
    if (note !== undefined && note.length > 1000)
      throw new Error("La description est trop longue.");
    const bytes = await file.read();
    if (bytes.byteLength !== file.byteSize)
      throw new Error("Le fichier a changé. Sélectionnez-le à nouveau.");
    const hash = await dependencies.digest(bytes);
    if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error("Impossible de vérifier le fichier.");
    const prepared = await prepareClientTontineIncidentUpload(session, group, incident, {
      contentHash: hash,
      contentType: file.contentType,
      byteSize: bytes.byteLength,
    });
    const url = new URL(prepared.uploadUrl);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (
      url.username ||
      url.password ||
      (url.protocol !== "https:" && !(local && url.protocol === "http:")) ||
      prepared.method !== "PUT" ||
      prepared.status !== "PENDING_UPLOAD" ||
      !/^tnid_[a-f0-9]{32}$/.test(prepared.documentReference) ||
      !Number.isFinite(Date.parse(prepared.expiresAt)) ||
      Date.parse(prepared.expiresAt) <= Date.now()
    )
      throw new Error("Le dépôt sécurisé est indisponible ou expiré.");
    const keys = Object.keys(prepared.headers);
    if (
      keys.length !== 4 ||
      keys.some(
        (key) =>
          ![
            "Content-Type",
            "x-amz-checksum-sha256",
            "x-amz-server-side-encryption",
            "If-None-Match",
          ].includes(key),
      ) ||
      prepared.headers["Content-Type"] !== file.contentType ||
      prepared.headers["x-amz-server-side-encryption"] !== "AES256" ||
      prepared.headers["If-None-Match"] !== "*" ||
      !/^[A-Za-z0-9+/]{43}=$/.test(prepared.headers["x-amz-checksum-sha256"] ?? "")
    )
      throw new Error("Le dépôt sécurisé est invalide.");
    const uploaded = await dependencies.upload(prepared.uploadUrl, {
      method: "PUT",
      headers: prepared.headers,
      body: bytes.buffer,
      redirect: "error",
      credentials: "omit",
    });
    if (!uploaded.ok) throw new Error("Le document n’a pas pu être déposé.");
    const confirmed = await confirmClientTontineIncidentUpload(
      session,
      group,
      incident,
      prepared.documentReference,
    );
    if (
      confirmed.documentReference !== prepared.documentReference ||
      !["UPLOADED", "ATTACHED"].includes(confirmed.status)
    )
      throw new Error("Confirmation du document indisponible.");
    const attached = await attachClientTontineMemberIncidentEvidence(session, group, incident, {
      secureDocumentReference: prepared.documentReference,
      ...(note ? { description: note } : {}),
    });
    const records = await listClientTontineMemberIncidentEvidence(session, group, incident);
    if (
      !records.some(
        (record) =>
          record.publicReference === attached.publicReference &&
          record.secureDocumentReference === prepared.documentReference,
      )
    )
      throw new Error("Confirmation persistante indisponible. Actualisez avant un nouvel envoi.");
    return records;
  } finally {
    await file.dispose();
  }
}
