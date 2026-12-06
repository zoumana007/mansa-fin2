"use client";

import { useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
const dateFormat = new Intl.DateTimeFormat("fr", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
});

interface Occurrence {
  id: string;
  scheduledAt: string;
  scheduleReference: string;
  amount: string;
  currencyCode: string;
  environment: string;
  recordedRetries: number;
  current: boolean;
}

function isOccurrence(value: unknown): value is Occurrence {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    uuid.test(row.id) &&
    typeof row.scheduledAt === "string" &&
    Number.isFinite(Date.parse(row.scheduledAt)) &&
    typeof row.scheduleReference === "string" &&
    /^str_[a-f0-9]{32}$/u.test(row.scheduleReference) &&
    typeof row.amount === "string" &&
    /^\d+$/u.test(row.amount) &&
    typeof row.currencyCode === "string" &&
    /^[A-Z]{3}$/u.test(row.currencyCode) &&
    typeof row.environment === "string" &&
    typeof row.current === "boolean" &&
    typeof row.recordedRetries === "number" &&
    Number.isSafeInteger(row.recordedRetries)
  );
}

async function request(session: ControlSession, suffix: string, reason?: string): Promise<unknown> {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/transfers/admin/scheduled-reconciliation${suffix}`,
    {
      method: reason === undefined ? "GET" : "POST",
      cache: "no-store",
      redirect: "error",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
      ...(reason === undefined ? {} : { body: JSON.stringify({ reason }) }),
    },
  );
  if (response.status === 409) throw new Error("Cette occurrence a changé. Rechargez la liste.");
  if (!response.ok) throw new Error("Impossible de confirmer la vérification.");
  return response.json();
}

export function ScheduledReconciliationWorkspace({ session }: { session: ControlSession }) {
  const [items, setItems] = useState<Occurrence[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Vérification indisponible.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function load(next: string | null) {
    return run(async () => {
      const raw = await request(
        session,
        next === null ? "" : `?cursor=${encodeURIComponent(next)}`,
      );
      if (
        typeof raw !== "object" ||
        raw === null ||
        !("items" in raw) ||
        !Array.isArray(raw.items) ||
        !raw.items.every(isOccurrence) ||
        !("nextCursor" in raw) ||
        (raw.nextCursor !== null &&
          (typeof raw.nextCursor !== "string" || !uuid.test(raw.nextCursor)))
      )
        throw new Error("Liste des occurrences invalide.");
      const { items: page, nextCursor } = raw;
      setItems((previous) => (next === null ? page : [...(previous ?? []), ...page]));
      setCursor(nextCursor);
      setSelected(null);
      setReason("");
    });
  }

  function verify(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected === null) return;
    const id = selected;
    void run(async () => {
      const raw = await request(session, `/${encodeURIComponent(id)}`, reason.trim());
      if (typeof raw !== "object" || raw === null || !("status" in raw))
        throw new Error("Résultat de vérification invalide.");
      if (raw.status === "UNRESOLVED") {
        setMessage("Aucune preuve suffisante. L’occurrence reste en pause, sans nouveau débit.");
        return;
      }
      if (
        raw.status !== "CONFIRMED" ||
        !("transferReference" in raw) ||
        typeof raw.transferReference !== "string" ||
        !/^trf_[a-f0-9]{32}$/u.test(raw.transferReference) ||
        !("postedAt" in raw) ||
        typeof raw.postedAt !== "string" ||
        !Number.isFinite(Date.parse(raw.postedAt))
      )
        throw new Error("Résultat de vérification invalide.");
      setMessage(
        `Débit déjà comptabilisé le ${dateFormat.format(new Date(raw.postedAt))} UTC · ${raw.transferReference}. Aucun nouveau débit.`,
      );
      setItems((previous) => previous?.filter((item) => item.id !== id) ?? null);
      setSelected(null);
      setReason("");
    });
  }

  return (
    <section className="workspace" aria-labelledby="scheduled-reconcile-title">
      <h2 id="scheduled-reconcile-title">Virements planifiés à vérifier</h2>
      <p>Cette vérification rapproche un débit existant. Elle ne relance aucun paiement.</p>
      <button type="button" disabled={busy} onClick={() => void load(null)}>
        Charger les occurrences
      </button>
      {items?.length === 0 ? <p>Aucune occurrence à afficher.</p> : null}
      {items === null || items.length === 0 ? null : (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <p>
                {item.scheduleReference} · {dateFormat.format(new Date(item.scheduledAt))} UTC ·{" "}
                {item.environment}
              </p>
              <p>
                {item.amount} unités minimales {item.currencyCode} ·{" "}
                {item.current
                  ? `${String(item.recordedRetries)} reprises enregistrées`
                  : "Occurrence antérieure, traitement séparé"}
              </p>
              {item.current ? (
                <button
                  type="button"
                  aria-pressed={selected === item.id}
                  disabled={busy}
                  onClick={() => {
                    setSelected(item.id);
                    setReason("");
                    setMessage("");
                  }}
                >
                  Sélectionner
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {cursor === null ? null : (
        <button type="button" disabled={busy} onClick={() => void load(cursor)}>
          Charger la suite
        </button>
      )}
      {selected === null ? null : (
        <form className="auth-form" onSubmit={verify}>
          <label htmlFor="scheduled-reconcile-reason">Motif de la vérification</label>
          <input
            id="scheduled-reconcile-reason"
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <button type="submit" disabled={busy}>
            Vérifier le paiement enregistré
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
