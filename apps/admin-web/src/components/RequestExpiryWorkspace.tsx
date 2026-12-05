"use client";

import { useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";

interface Policy {
  requestDays: number;
  shareDays: number;
  reminderLimit: number;
  reminderCooldownHours: number;
  version: number;
}

async function requestPolicy(
  session: ControlSession,
  input?: Policy & { reason: string },
): Promise<Policy> {
  if (
    !session.access.mfaVerified ||
    !session.access.permissions.has("transfer.request-expiry.manage")
  )
    throw new Error("Cette configuration nécessite le droit dédié et une session MFA.");
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/transfers/admin/request-expiry-policy`,
    {
      method: input === undefined ? "GET" : "PATCH",
      headers: {
        authorization: `Bearer ${session.accessToken}`,
        "content-type": "application/json",
      },
      cache: "no-store",
      redirect: "error",
      ...(input === undefined ? {} : { body: JSON.stringify(input) }),
    },
  );
  if (response.status === 409)
    throw new Error("Ce réglage a changé. Rechargez-le avant d’enregistrer.");
  if (!response.ok) throw new Error("Impossible de confirmer le réglage.");
  const raw: unknown = await response.json();
  if (
    typeof raw !== "object" ||
    raw === null ||
    !("requestDays" in raw) ||
    typeof raw.requestDays !== "number" ||
    !("shareDays" in raw) ||
    typeof raw.shareDays !== "number" ||
    !("reminderLimit" in raw) ||
    typeof raw.reminderLimit !== "number" ||
    !Number.isInteger(raw.reminderLimit) ||
    raw.reminderLimit < 0 ||
    raw.reminderLimit > 10 ||
    !("reminderCooldownHours" in raw) ||
    typeof raw.reminderCooldownHours !== "number" ||
    !Number.isInteger(raw.reminderCooldownHours) ||
    raw.reminderCooldownHours < 1 ||
    raw.reminderCooldownHours > 720 ||
    !("version" in raw) ||
    typeof raw.version !== "number" ||
    ![raw.requestDays, raw.shareDays].every(
      (days) => Number.isInteger(days) && days >= 1 && days <= 90,
    ) ||
    !Number.isSafeInteger(raw.version) ||
    raw.version < 1
  )
    throw new Error("Réglage retourné invalide.");
  return {
    requestDays: raw.requestDays,
    shareDays: raw.shareDays,
    reminderLimit: raw.reminderLimit,
    reminderCooldownHours: raw.reminderCooldownHours,
    version: raw.version,
  };
}

export function RequestExpiryWorkspace({ session }: { session: ControlSession }) {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [requestDays, setRequestDays] = useState("");
  const [shareDays, setShareDays] = useState("");
  const [reminderLimit, setReminderLimit] = useState("");
  const [reminderCooldownHours, setReminderCooldownHours] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  const load = async () => {
    setPending(true);
    setMessage("");
    try {
      const current = await requestPolicy(session);
      setPolicy(current);
      setRequestDays(String(current.requestDays));
      setShareDays(String(current.shareDays));
      setReminderLimit(String(current.reminderLimit));
      setReminderCooldownHours(String(current.reminderCooldownHours));
    } catch (error) {
      setPolicy(null);
      setMessage(error instanceof Error ? error.message : "Chargement impossible.");
    } finally {
      setPending(false);
    }
  };
  const save = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || policy === null) return;
    setPending(true);
    setMessage("");
    try {
      const updated = await requestPolicy(session, {
        requestDays: Number(requestDays),
        shareDays: Number(shareDays),
        reminderLimit: Number(reminderLimit),
        reminderCooldownHours: Number(reminderCooldownHours),
        version: policy.version,
        reason: reason.trim(),
      });
      setPolicy(updated);
      setRequestDays(String(updated.requestDays));
      setShareDays(String(updated.shareDays));
      setReminderLimit(String(updated.reminderLimit));
      setReminderCooldownHours(String(updated.reminderCooldownHours));
      setReason("");
      setMessage(
        "Échéances enregistrées pour les nouvelles demandes ; règles de rappel mises à jour.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Enregistrement impossible.");
    } finally {
      setPending(false);
    }
  };
  return (
    <section className="workspace" aria-labelledby="request-expiry-title">
      <h2 id="request-expiry-title">Échéances et rappels des demandes</h2>
      <p>Les nouvelles durées ne modifient pas les demandes et les parts déjà créées.</p>
      <button type="button" disabled={pending} onClick={() => void load()}>
        Charger les réglages
      </button>
      {policy === null ? null : (
        <form className="auth-form" onSubmit={(event) => void save(event)}>
          <label htmlFor="request-expiry-days">Demandes d’argent (jours)</label>
          <input
            id="request-expiry-days"
            required
            type="number"
            min={1}
            max={90}
            step={1}
            value={requestDays}
            onChange={(event) => {
              setRequestDays(event.target.value);
            }}
          />
          <label htmlFor="share-expiry-days">Parts de dépense (jours)</label>
          <input
            id="share-expiry-days"
            required
            type="number"
            min={1}
            max={90}
            step={1}
            value={shareDays}
            onChange={(event) => {
              setShareDays(event.target.value);
            }}
          />
          <label htmlFor="request-reminder-limit">
            Rappels maximum par part (0 pour désactiver)
          </label>
          <input
            id="request-reminder-limit"
            required
            type="number"
            min={0}
            max={10}
            step={1}
            value={reminderLimit}
            onChange={(event) => {
              setReminderLimit(event.target.value);
            }}
          />
          <label htmlFor="request-reminder-cooldown">Délai minimum entre rappels (heures)</label>
          <input
            id="request-reminder-cooldown"
            required
            type="number"
            min={1}
            max={720}
            step={1}
            value={reminderCooldownHours}
            onChange={(event) => {
              setReminderCooldownHours(event.target.value);
            }}
          />
          <label htmlFor="request-expiry-reason">Motif de la modification</label>
          <input
            id="request-expiry-reason"
            required
            minLength={5}
            maxLength={500}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <button type="submit" disabled={pending}>
            Enregistrer les règles
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
