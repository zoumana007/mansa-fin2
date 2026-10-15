import type { ControlSession } from "../auth/control-session";
export interface CompletionContext {
  reference: string;
  countryCode: string;
  environment: string;
}
export type TerminalKind = "completion" | "cancellation" | "archive";
export interface CompletionStatus {
  publicReference: string;
  status: string;
  mode: "MANUAL" | "AUTOMATIC";
  blockers: string[];
  roundCount: number;
}
export function parseCompletion(value: unknown): CompletionStatus {
  if (
    typeof value !== "object" ||
    value === null ||
    !("publicReference" in value) ||
    typeof value.publicReference !== "string" ||
    !("status" in value) ||
    typeof value.status !== "string" ||
    !("mode" in value) ||
    (value.mode !== "MANUAL" && value.mode !== "AUTOMATIC") ||
    !("blockers" in value) ||
    !Array.isArray(value.blockers) ||
    !value.blockers.every((item: unknown) => typeof item === "string") ||
    !("roundCount" in value) ||
    typeof value.roundCount !== "number" ||
    !Number.isSafeInteger(value.roundCount) ||
    value.roundCount < 0
  )
    throw new Error("Dossier de clôture incohérent.");
  return {
    publicReference: value.publicReference,
    status: value.status,
    mode: value.mode,
    blockers: value.blockers,
    roundCount: value.roundCount,
  };
}
export async function completionRequest(
  session: ControlSession,
  context: CompletionContext,
  action: "READ" | "CONFIGURE" | "COMPLETE",
  decision?: { mode: "MANUAL" | "AUTOMATIC"; note: string },
  fetcher: typeof fetch = fetch,
  kind: TerminalKind = "completion",
) {
  if (
    !["completion", "cancellation", "archive"].includes(kind) ||
    (kind !== "completion" && action === "CONFIGURE")
  )
    throw new Error("Action terminale invalide.");
  const permission =
    kind === "archive"
      ? "tontine.archive.execute"
      : kind === "cancellation"
        ? "tontine.cancellation.execute"
        : action === "CONFIGURE"
          ? "tontine.completion.configure"
          : "tontine.completion.execute";
  if (
    !session.access.authenticated ||
    !session.access.mfaVerified ||
    !session.access.permissions.has(permission)
  )
    throw new Error("Action non autorisée.");
  const base = new URL(session.apiBaseUrl);
  if (
    base.username ||
    base.password ||
    base.search ||
    base.hash ||
    (base.protocol !== "https:" &&
      !(base.protocol === "http:" && ["localhost", "127.0.0.1"].includes(base.hostname)))
  )
    throw new Error("Adresse API non sécurisée.");
  if (
    !/^tnt_[A-Za-z0-9_-]+$/.test(context.reference) ||
    !/^[A-Z]{2}$/.test(context.countryCode) ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,29}$/.test(context.environment)
  )
    throw new Error("Contexte invalide.");
  if (
    action !== "READ" &&
    (!decision ||
      decision.note.trim().length < 3 ||
      decision.note.length > 500 ||
      !["MANUAL", "AUTOMATIC"].includes(decision.mode))
  )
    throw new Error("Confirmation motivée requise.");
  const payload = { countryCode: context.countryCode, environment: context.environment };
  const path = `${session.apiBaseUrl.replace(/\/$/, "")}/v1/tontines/${encodeURIComponent(context.reference)}/${kind}`;
  const url =
    action === "READ"
      ? `${path}?${new URLSearchParams(payload)}`
      : path + (action === "CONFIGURE" ? "/configuration" : "");
  const response = await fetcher(url, {
    method: action === "READ" ? "GET" : "POST",
    cache: "no-store",
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(30_000),
    headers: {
      authorization: `Bearer ${session.accessToken}`,
      ...(action === "READ" ? {} : { "content-type": "application/json" }),
    },
    ...(action === "READ"
      ? {}
      : {
          body: JSON.stringify({
            ...payload,
            note: decision?.note.trim(),
            ...(action === "CONFIGURE" ? { mode: decision?.mode } : {}),
          }),
        }),
  });
  if (!response.ok) throw new Error("Résultat non confirmé. Rechargez le dossier.");
  const value: unknown = await response.json();
  if (action === "READ") {
    const result = parseCompletion(value);
    if (result.publicReference !== context.reference) throw new Error("Dossier substitué.");
    return result;
  }
  return null;
}
