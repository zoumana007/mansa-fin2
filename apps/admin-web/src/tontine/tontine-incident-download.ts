import type { ControlSession } from "../auth/control-session";
import {
  canReviewTontineMemberIncidents,
  canResolveTontineDisputes,
} from "./tontine-dispute-access";
import { TontineDisputeControlAccessError } from "./tontine-dispute-control-client";

export async function downloadTontineIncidentEvidenceForReview(
  session: ControlSession,
  group: string,
  incident: string,
  evidence: string,
  fetcher: typeof fetch = fetch,
) {
  if (!canReviewTontineMemberIncidents(session.access))
    throw new TontineDisputeControlAccessError("Consultation du justificatif non autorisée.");
  return downloadEvidence(
    session,
    `${encodeURIComponent(group)}/member-incidents/${encodeURIComponent(incident)}/evidence/${encodeURIComponent(evidence)}/download/review`,
    fetcher,
  );
}

export async function downloadTontineDisputeEvidenceForReview(
  session: ControlSession,
  group: string,
  dispute: string,
  evidence: string,
  fetcher: typeof fetch = fetch,
) {
  if (!canResolveTontineDisputes(session.access))
    throw new TontineDisputeControlAccessError("Consultation du justificatif non autorisée.");
  const file = await downloadEvidence(
    session,
    `${encodeURIComponent(group)}/disputes/${encodeURIComponent(dispute)}/evidence/${encodeURIComponent(evidence)}/pdf/review`,
    fetcher,
  );
  if (file.blob.type !== "application/pdf") throw new Error("Format de preuve invalide.");
  if ((await file.blob.slice(0, 5).text()) !== "%PDF-")
    throw new Error("Format de preuve invalide.");
  return { ...file, filename: "mansa-preuve-litige-tontine.pdf" };
}

async function downloadEvidence(session: ControlSession, path: string, fetcher: typeof fetch) {
  const base = new URL(session.apiBaseUrl);
  if (
    base.username ||
    base.password ||
    (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)))
  )
    throw new Error("Destination du justificatif invalide.");
  const url = `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort();
  }, 30_000);
  try {
    const response = await fetcher(url, {
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: controller.signal,
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    const type = response.headers.get("content-type")?.split(";")[0]?.trim();
    const extension =
      type === "application/pdf"
        ? "pdf"
        : type === "image/png"
          ? "png"
          : type === "image/jpeg"
            ? "jpg"
            : null;
    const length = Number(response.headers.get("content-length"));
    if (
      response.status !== 200 ||
      response.redirected ||
      (response.url && response.url !== url) ||
      !extension ||
      !type ||
      !Number.isSafeInteger(length) ||
      length < 1 ||
      length > 10 * 1024 * 1024
    )
      throw new Error("Ce justificatif vérifié n’est pas disponible.");
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength !== length) throw new Error("Le justificatif reçu est incomplet.");
    return {
      blob: new Blob([buffer], { type }),
      filename: `mansa-justificatif-tontine.${extension}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function saveIncidentEvidence(file: { blob: Blob; filename: string }) {
  const url = URL.createObjectURL(file.blob);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = file.filename;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    URL.revokeObjectURL(url);
  }
}
