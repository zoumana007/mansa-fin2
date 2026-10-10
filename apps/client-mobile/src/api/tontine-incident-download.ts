import type { ClientSession } from "./client-session";

export async function downloadClientTontineIncidentEvidence(
  session: ClientSession,
  group: string,
  incident: string,
  evidence: string,
  fetcher: typeof fetch = fetch,
) {
  const base = new URL(session.apiBaseUrl);
  if (
    base.username ||
    base.password ||
    (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)))
  )
    throw new Error("Destination du justificatif invalide.");
  const url = `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(group)}/member-incidents/${encodeURIComponent(incident)}/evidence/${encodeURIComponent(evidence)}/download`;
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
    const contentType = response.headers.get("content-type")?.split(";")[0]?.trim();
    const extension =
      contentType === "application/pdf"
        ? "pdf"
        : contentType === "image/png"
          ? "png"
          : contentType === "image/jpeg"
            ? "jpg"
            : null;
    const length = Number(response.headers.get("content-length"));
    if (
      response.status !== 200 ||
      response.redirected ||
      (response.url && response.url !== url) ||
      !extension ||
      !contentType ||
      !Number.isSafeInteger(length) ||
      length < 1 ||
      length > 10 * 1024 * 1024
    )
      throw new Error("Ce justificatif vérifié n’est pas disponible.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength !== length) throw new Error("Le justificatif reçu est incomplet.");
    return { bytes, contentType, extension };
  } finally {
    clearTimeout(timer);
  }
}
