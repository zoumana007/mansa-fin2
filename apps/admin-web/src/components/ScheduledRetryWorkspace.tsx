"use client";

import { useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";

interface Policy {
  delayMinutes: number;
  maxRetries: number;
  version: number;
}

async function request(session: ControlSession, input?: Policy & { reason: string }) {
  const response = await fetch(
    `${session.apiBaseUrl.replace(/\/$/, "")}/v1/transfers/admin/scheduled-retry-policy`,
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
  if (!response.ok) throw new Error("Impossible de confirmer la politique de reprise.");
  const raw: unknown = await response.json();
  if (typeof raw !== "object" || raw === null) throw new Error("Réglage retourné invalide.");
  const { delayMinutes, maxRetries, version } = raw as Record<string, unknown>;
  if (
    typeof delayMinutes !== "number" ||
    !Number.isInteger(delayMinutes) ||
    delayMinutes < 1 ||
    delayMinutes > 1440 ||
    typeof maxRetries !== "number" ||
    !Number.isInteger(maxRetries) ||
    maxRetries < 0 ||
    maxRetries > 20 ||
    typeof version !== "number" ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw new Error("Réglage retourné invalide.");
  return { delayMinutes, maxRetries, version };
}

export function ScheduledRetryWorkspace({ session }: { session: ControlSession }) {
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [delay, setDelay] = useState("");
  const [retries, setRetries] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function submit(input?: Policy & { reason: string }) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const current = await request(session, input);
      setPolicy(current);
      setDelay(String(current.delayMinutes));
      setRetries(String(current.maxRetries));
      setReason("");
      setMessage(input === undefined ? "" : "Politique enregistrée et auditée.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Le réglage n’a pas pu être confirmé.");
    } finally {
      setBusy(false);
    }
  }
  function save(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (policy !== null)
      void submit({
        delayMinutes: Number(delay),
        maxRetries: Number(retries),
        version: policy.version,
        reason: reason.trim(),
      });
  }
  return (
    <section className="workspace" aria-labelledby="scheduled-retry-title">
      <h2 id="scheduled-retry-title">Reprises des virements planifiés</h2>
      <p>Ne relance pas les programmations déjà mises en pause.</p>
      <button type="button" disabled={busy} onClick={() => void submit()}>
        Charger les réglages
      </button>
      {policy === null ? null : (
        <form className="auth-form" onSubmit={save}>
          <label htmlFor="scheduled-retry-delay">Délai de reprise (minutes)</label>
          <input
            id="scheduled-retry-delay"
            type="number"
            min={1}
            max={1440}
            required
            value={delay}
            onChange={(event) => {
              setDelay(event.target.value);
            }}
          />
          <label htmlFor="scheduled-retry-limit">
            Reprises maximum après la première tentative (0 pour désactiver)
          </label>
          <input
            id="scheduled-retry-limit"
            type="number"
            min={0}
            max={20}
            required
            value={retries}
            onChange={(event) => {
              setRetries(event.target.value);
            }}
          />
          <label htmlFor="scheduled-retry-reason">Motif de la modification</label>
          <input
            id="scheduled-retry-reason"
            minLength={5}
            maxLength={500}
            required
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <button type="submit" disabled={busy}>
            Enregistrer
          </button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
