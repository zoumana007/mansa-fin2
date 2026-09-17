import type { ClientSession } from "./client-session";

export interface AnalyticalAllocation {
  category: string;
  amount: string;
  currencyCode: string;
}

export interface AnalyticalSplitRevision {
  version: number;
  currencyCode: string;
  allocations: { category: string; amount: string }[];
}

type Fetcher = typeof fetch;

export interface AnalyticalSplitContext {
  baseAmount: string;
  currencyCode: string;
  revision: AnalyticalSplitRevision | null;
}

export class AnalyticalSplitApiError extends Error {
  constructor(public readonly status: number) {
    super(
      status === 409
        ? "La répartition a changé ou cette dépense ne peut pas être répartie. Rechargez avant de réessayer."
        : status === 401
          ? "Votre session a expiré. Reconnectez-vous."
          : status === 403
            ? "La répartition n’est pas disponible pour votre compte."
            : status === 404
              ? "Cette dépense n’est plus accessible."
              : status === 400
                ? "Vérifiez les montants, les catégories et la devise."
                : "La répartition est momentanément indisponible. Réessayez.",
    );
  }
}

async function request<T>(
  session: ClientSession,
  path: string,
  init: RequestInit | undefined,
  fetcher: Fetcher,
): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("authorization", `Bearer ${session.accessToken}`);
  if (init?.body !== undefined) headers.set("content-type", "application/json");
  const response = await fetcher(`${session.apiBaseUrl.replace(/\/$/, "")}${path}`, {
    ...init,
    headers,
  });
  if (!response.ok) throw new AnalyticalSplitApiError(response.status);
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Réponse de répartition illisible. Rechargez avant de réessayer.");
  }
  return payload as T;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function getAnalyticalSplitContext(
  session: ClientSession,
  transactionId: string,
  fetcher: Fetcher = fetch,
): Promise<AnalyticalSplitContext> {
  const value = await request<unknown>(
    session,
    `/v1/transaction-category-splits/${encodeURIComponent(transactionId)}/context`,
    undefined,
    fetcher,
  );
  if (
    !isRecord(value) ||
    typeof value.baseAmount !== "string" ||
    !/^[1-9]\d*$/.test(value.baseAmount) ||
    typeof value.currencyCode !== "string" ||
    !/^[A-Z]{3}$/.test(value.currencyCode)
  )
    throw new Error("Les données de répartition sont invalides. Rechargez avant de réessayer.");
  if (value.revision !== null) {
    const revision = value.revision;
    if (
      !isRecord(revision) ||
      !Number.isSafeInteger(revision.version) ||
      Number(revision.version) < 1 ||
      revision.currencyCode !== value.currencyCode ||
      !Array.isArray(revision.allocations) ||
      revision.allocations.length === 0 ||
      revision.allocations.length > 100
    )
      throw new Error("La répartition enregistrée est invalide.");
    const seen = new Set<string>();
    let total = 0n;
    const allocations: unknown[] = revision.allocations;
    for (const raw of allocations) {
      if (
        !isRecord(raw) ||
        typeof raw.category !== "string" ||
        raw.category.trim().length === 0 ||
        raw.category.length > 80 ||
        typeof raw.amount !== "string" ||
        !/^[1-9]\d{0,18}$/.test(raw.amount)
      )
        throw new Error("La répartition enregistrée est invalide.");
      const key = raw.category.normalize("NFC").trim().toLocaleLowerCase("fr-FR");
      if (seen.has(key))
        throw new Error("La répartition enregistrée contient des catégories en double.");
      seen.add(key);
      total += BigInt(raw.amount);
    }
    if (total !== BigInt(value.baseAmount))
      throw new Error("La répartition enregistrée ne correspond plus à la dépense.");
  }
  return value as unknown as AnalyticalSplitContext;
}

export function getAnalyticalSplit(
  session: ClientSession,
  transactionId: string,
  fetcher: Fetcher = fetch,
): Promise<AnalyticalSplitRevision | null> {
  return request(
    session,
    `/v1/transaction-category-splits/${encodeURIComponent(transactionId)}`,
    undefined,
    fetcher,
  );
}

export async function replaceAnalyticalSplit(
  session: ClientSession,
  transactionId: string,
  currencyCode: string,
  allocations: { category: string; amount: string }[],
  expectedVersion: number,
  fetcher: Fetcher = fetch,
): Promise<AnalyticalAllocation[]> {
  const result = await request<unknown>(
    session,
    `/v1/transaction-category-splits/${encodeURIComponent(transactionId)}`,
    { method: "PUT", body: JSON.stringify({ currencyCode, allocations, expectedVersion }) },
    fetcher,
  );
  if (!Array.isArray(result) || result.length !== allocations.length)
    throw new Error("Enregistrement non confirmé. Rechargez la répartition.");
  const saved: AnalyticalAllocation[] = [];
  const expected = new Map(
    allocations.map((line) => [line.category.normalize("NFC").trim(), line.amount]),
  );
  for (const item of result as unknown[]) {
    if (
      !isRecord(item) ||
      typeof item.category !== "string" ||
      typeof item.amount !== "string" ||
      item.currencyCode !== currencyCode ||
      expected.get(item.category) !== item.amount
    )
      throw new Error("Enregistrement non confirmé. Rechargez la répartition.");
    expected.delete(item.category);
    saved.push({ category: item.category, amount: item.amount, currencyCode });
  }
  if (expected.size !== 0)
    throw new Error("Enregistrement non confirmé. Rechargez la répartition.");
  return saved;
}
