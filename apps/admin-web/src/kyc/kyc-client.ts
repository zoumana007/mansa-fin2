import type { ControlSession } from "../auth/control-session";
export type { ControlSession } from "../auth/control-session";
import { canReadKyc, canReadKycAudit, canReviewKyc } from "./kyc-access";

export interface ControlKycProfile {
  id: string;
  userId: string;
  countryCode: string;
  level: string;
  requestedLevel: string;
  status: string;
  decisionReason: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  expiresAt: string | null;
  version: number;
}

export interface ControlKycAuditEntry {
  id: string;
  profileId: string;
  actorUserId: string | null;
  action: string;
  reason: string | null;
  createdAt: string;
}

export type KycReviewDecision =
  "APPROVED" | "REJECTED" | "ADDITIONAL_INFORMATION_REQUIRED" | "SUSPENDED";

type Fetcher = typeof fetch;

export class ControlAccessError extends Error {}

function endpoint(session: ControlSession, path: string): string {
  return `${session.apiBaseUrl.replace(/\/$/, "")}${path}`;
}

async function parse<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json();
  if (!response.ok) {
    const message =
      typeof payload === "object" && payload !== null && "message" in payload
        ? String(payload.message)
        : "La demande MANSA Control a échoué.";
    throw new Error(message);
  }
  return payload as T;
}

export async function listKycProfiles(
  session: ControlSession,
  fetcher: Fetcher = fetch,
): Promise<ControlKycProfile[]> {
  if (!canReadKyc(session.access)) throw new ControlAccessError("Accès KYC non autorisé");
  return parse<ControlKycProfile[]>(
    await fetcher(endpoint(session, "/v1/kyc"), {
      cache: "no-store",
      headers: { authorization: `Bearer ${session.accessToken}` },
    }),
  );
}

export async function reviewKycProfile(
  session: ControlSession,
  profileId: string,
  input: {
    decision: KycReviewDecision;
    reason: string;
    expectedVersion: number;
    expiresAt?: string;
  },
  fetcher: Fetcher = fetch,
): Promise<ControlKycProfile> {
  if (!canReviewKyc(session.access)) throw new ControlAccessError("Revue KYC non autorisée");
  return parse<ControlKycProfile>(
    await fetcher(endpoint(session, `/v1/kyc/${encodeURIComponent(profileId)}/review`), {
      method: "POST",
      cache: "no-store",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(input),
    }),
  );
}

export async function listKycAudit(
  session: ControlSession,
  fetcher: Fetcher = fetch,
): Promise<ControlKycAuditEntry[]> {
  if (!canReadKycAudit(session.access)) throw new ControlAccessError("Audit KYC non autorisé");
  return parse<ControlKycAuditEntry[]>(
    await fetcher(endpoint(session, "/v1/kyc/audit"), {
      cache: "no-store",
      headers: { authorization: `Bearer ${session.accessToken}` },
    }),
  );
}

export interface ControlKycDocument {
  id: string;
  kind: string;
  status: string;
}

const documentId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function listKycReviewDocuments(
  session: ControlSession,
  profileId: string,
  fetcher: Fetcher = fetch,
) {
  if (!canReviewKyc(session.access) || !documentId.test(profileId))
    throw new ControlAccessError("Accès aux pièces KYC non autorisé.");
  const records = await parse<unknown>(
    await fetcher(endpoint(session, `/v1/kyc/${profileId}/documents`), {
      cache: "no-store",
      redirect: "error",
      headers: { authorization: `Bearer ${session.accessToken}` },
    }),
  );
  if (!Array.isArray(records) || records.length > 100)
    throw new Error("Liste de pièces KYC invalide.");
  return records.map((entry: unknown): ControlKycDocument => {
    if (
      entry === null ||
      typeof entry !== "object" ||
      !("id" in entry) ||
      typeof entry.id !== "string" ||
      !documentId.test(entry.id) ||
      !("kind" in entry) ||
      typeof entry.kind !== "string" ||
      !("status" in entry) ||
      typeof entry.status !== "string"
    )
      throw new Error("Pièce KYC invalide.");
    return { id: entry.id, kind: entry.kind, status: entry.status };
  });
}

export async function downloadKycReviewDocument(
  session: ControlSession,
  profileId: string,
  id: string,
  fetcher: Fetcher = fetch,
) {
  if (!canReviewKyc(session.access) || !documentId.test(profileId) || !documentId.test(id))
    throw new ControlAccessError("Accès à la pièce KYC non autorisé.");
  const base = new URL(session.apiBaseUrl);
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)))
  )
    throw new ControlAccessError("Destination de la pièce KYC invalide.");
  const response = await fetcher(endpoint(session, `/v1/kyc/${profileId}/documents/${id}/file`), {
    cache: "no-store",
    redirect: "error",
    headers: { authorization: `Bearer ${session.accessToken}` },
    signal: AbortSignal.timeout(30_000),
  });
  const kind = response.headers.get("content-type")?.split(";")[0];
  const extension =
    kind === "application/pdf"
      ? "pdf"
      : kind === "image/png"
        ? "png"
        : kind === "image/jpeg"
          ? "jpg"
          : null;
  const size = Number(response.headers.get("content-length"));
  if (
    response.status !== 200 ||
    response.redirected ||
    extension === null ||
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > 10485760
  )
    throw new Error("Téléchargement de la pièce KYC non confirmé.");
  const blob = await response.blob();
  if (blob.size !== size) throw new Error("La pièce KYC téléchargée est incomplète.");
  return { blob, filename: `mansa-kyc-${id}.${extension}` };
}
