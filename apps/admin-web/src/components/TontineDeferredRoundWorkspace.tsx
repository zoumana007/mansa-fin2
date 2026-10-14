import { useEffect, useRef, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import { requestRoundReplan, type RoundReplanDecision } from "../tontine/tontine-round-replan";
import {
  canReadDeferredApplication,
  requestDeferredApplication,
  readDeferredForDecision,
  deferredIntentConfirmed,
  type DeferredIntent,
  type DeferredApplication,
  type DeferredPhase,
} from "../tontine/tontine-deferred-round";
const phases: DeferredPhase[] = ["COMPLIANCE", "FRAUD", "EXECUTION"];
export function TontineDeferredRoundWorkspace({ session }: { session: ControlSession }) {
  const available = phases.filter((phase) => canReadDeferredApplication(session, phase));
  const [phase, setPhase] = useState<DeferredPhase>(available[0] ?? "COMPLIANCE");
  const [reference, setReference] = useState("");
  const [round, setRound] = useState("1");
  const [country, setCountry] = useState("");
  const [environment, setEnvironment] = useState("development");
  const [application, setApplication] = useState("");
  const [note, setNote] = useState("");
  const [plan, setPlan] = useState<RoundReplanDecision | null>(null);
  const [proof, setProof] = useState<DeferredApplication | null>(null);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [message, setMessage] = useState("");
  const alive = useRef(true);
  const running = useRef(false);
  const pending = useRef<DeferredIntent | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  function invalidate() {
    setPlan(null);
    setProof(null);
    setConfirmed(false);
    setMessage("");
  }
  async function act(
    operation: "plan" | "read" | "lookup" | "prepare" | "approve" | "reject" | "apply",
  ) {
    const mutation = !["plan", "read", "lookup"].includes(operation);
    if (
      running.current ||
      !canReadDeferredApplication(session, phase) ||
      (mutation && (!confirmed || uncertain))
    )
      return;
    if (pending.current !== null && operation !== "read" && operation !== "lookup") return;
    if (mutation) {
      if (operation === "prepare" && plan) pending.current = { kind: "prepare", plan };
      else if (operation === "apply" && proof) pending.current = { kind: "apply", proof };
      else if (
        (operation === "approve" || operation === "reject") &&
        proof &&
        phase !== "EXECUTION"
      )
        pending.current = { kind: "review", proof, phase, approve: operation === "approve" };
      else return;
    }
    running.current = true;
    setBusy(true);
    setConfirmed(false);
    setMessage("");
    if (mutation) setUncertain(true);
    try {
      const context = { reference: reference.trim(), countryCode: country, environment };
      if (operation === "plan") {
        const read = await requestRoundReplan(session, context, Number(round), "read");
        if (
          !read ||
          !("payload" in read) ||
          !["APPROVED", "EXECUTED"].includes(read.status) ||
          read.payload.mode !== "DEFER"
        )
          throw new Error("Report consenti absent.");
        if (alive.current) {
          setPlan(read);
          setProof(null);
          setMessage(
            read.status === "EXECUTED"
              ? "Report déjà appliqué. Rapprochez son dossier sans nouvelle préparation."
              : "Consentement au report vérifié. Préparez un nouveau dossier de revue.",
          );
        }
      } else if (operation === "lookup" && plan) {
        const found = await readDeferredForDecision(session, context, plan.publicReference);
        if (pending.current !== null && !deferredIntentConfirmed(pending.current, found))
          throw new Error("L’opération initiale reste non confirmée.");
        if (alive.current) {
          if (found) {
            setApplication(found.publicReference);
            setProof(found);
            setPlan(null);
          }
          setMessage(
            found
              ? "Préparation persistante retrouvée sans nouvelle mutation."
              : "Aucun dossier persistant pour cette décision. Une nouvelle tentative doit conserver le même consentement.",
          );
        }
      } else {
        const command =
          operation === "prepare" && plan
            ? {
                kind: "prepare" as const,
                decisionReference: plan.publicReference,
                expectedSnapshotHash: plan.payload.snapshotHash,
                note,
              }
            : operation === "apply" && proof
              ? { kind: "apply" as const, expectedSnapshotHash: proof.snapshotHash, note }
              : ["approve", "reject"].includes(operation) && proof
                ? {
                    kind: "review" as const,
                    expectedSnapshotHash: proof.snapshotHash,
                    note,
                    approve: operation === "approve",
                  }
                : "read";
        if (mutation && command === "read") throw new Error("Relisez le dossier avant décision.");
        const result = await requestDeferredApplication(
          session,
          context,
          application.trim(),
          phase,
          command,
        );
        if (alive.current) setApplication(result.publicReference);
        const read = mutation
          ? await requestDeferredApplication(session, context, result.publicReference, phase)
          : result;
        if (read.snapshotHash !== result.snapshotHash || read.status !== result.status)
          throw new Error("Réponse non confirmée.");
        if (pending.current !== null && !deferredIntentConfirmed(pending.current, read))
          throw new Error("L’opération initiale reste non confirmée.");
        if (alive.current) {
          setProof(read);
          setPlan(null);
          setMessage(
            read.status === "APPLIED"
              ? "Report appliqué, délai de grâce conservé. Aucun paiement ; distribution toujours bloquée."
              : "Dossier persistant relu. Chaque revue et l’application exigent des opérateurs indépendants.",
          );
        }
      }
      if (alive.current) {
        pending.current = null;
        setUncertain(false);
      }
    } catch {
      if (alive.current)
        setMessage(
          mutation || uncertain
            ? "Résultat incertain : consultez le dossier avant toute nouvelle mutation."
            : "Lecture refusée. Vérifiez référence, permission et migration.",
        );
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  if (available.length === 0) return null;
  const locked = busy || uncertain;
  const terminal = proof?.status === "REJECTED" || proof?.status === "APPLIED";
  return (
    <section className="control-workspace" aria-label="Application contrôlée du report Tontine">
      <h2>Appliquer un report consenti</h2>
      <p>
        Deux nouvelles revues et un opérateur d’application distinct. Cette action ne paie pas le
        tour et ne réduit pas son montant contractuel.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void act("read");
        }}
      >
        <label>
          Rôle de consultation
          <select
            disabled={locked}
            value={phase}
            onChange={(event) => {
              setPhase(event.target.value as DeferredPhase);
              invalidate();
            }}
          >
            {available.map((value) => (
              <option key={value} value={value}>
                {value === "COMPLIANCE"
                  ? "Conformité"
                  : value === "FRAUD"
                    ? "Fraude"
                    : "Application"}
              </option>
            ))}
          </select>
        </label>
        <label>
          Tontine
          <input
            required
            disabled={locked}
            value={reference}
            onChange={(event) => {
              setReference(event.target.value);
              invalidate();
            }}
          />
        </label>
        <label>
          Pays
          <input
            required
            maxLength={2}
            disabled={locked}
            value={country}
            onChange={(event) => {
              setCountry(event.target.value.toUpperCase());
              invalidate();
            }}
          />
        </label>
        <label>
          Environnement
          <input
            required
            disabled={locked}
            value={environment}
            onChange={(event) => {
              setEnvironment(event.target.value);
              invalidate();
            }}
          />
        </label>
        <label>
          Dossier de report
          <input
            disabled={locked}
            value={application}
            onChange={(event) => {
              setApplication(event.target.value);
              invalidate();
            }}
          />
        </label>
        <button type="submit" disabled={busy || !application}>
          Consulter le dossier
        </button>
      </form>
      {phase === "COMPLIANCE" ? (
        <>
          <label>
            Tour
            <input
              type="number"
              min="1"
              disabled={locked}
              value={round}
              onChange={(event) => {
                setRound(event.target.value);
                invalidate();
              }}
            />
          </label>
          <button
            disabled={locked}
            onClick={() => {
              void act("plan");
            }}
          >
            Consulter le consentement au report
          </button>
        </>
      ) : null}
      {plan ? (
        <dl>
          <dt>Décision approuvée</dt>
          <dd>{plan.publicReference}</dd>
          <dt>Date proposée</dt>
          <dd>{plan.payload.newDueAt}</dd>
        </dl>
      ) : null}
      {plan && phase === "COMPLIANCE" ? (
        <button
          disabled={busy}
          onClick={() => {
            void act("lookup");
          }}
        >
          Rapprocher la préparation sans la répéter
        </button>
      ) : null}
      {proof ? (
        <dl>
          <dt>État du dossier</dt>
          <dd>{proof.status}</dd>
          <dt>Date précédente</dt>
          <dd>{proof.previousDueAt}</dd>
          <dt>Date reportée</dt>
          <dd>{proof.newDueAt}</dd>
          <dt>Nouveau délai de grâce</dt>
          <dd>{proof.newGraceEndsAt ?? "Sans délai de grâce"}</dd>
        </dl>
      ) : null}
      {plan || proof ? (
        <>
          <label>
            Justification
            <textarea
              maxLength={500}
              disabled={locked || terminal}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                setConfirmed(false);
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              disabled={locked || terminal}
              checked={confirmed}
              onChange={(event) => {
                setConfirmed(event.target.checked);
              }}
            />
            Je confirme cette action sur le dossier affiché, sans paiement.
          </label>
          {plan ? (
            <button
              disabled={
                locked || !confirmed || note.trim().length < 3 || plan.status !== "APPROVED"
              }
              onClick={() => {
                void act("prepare");
              }}
            >
              Préparer les nouvelles revues
            </button>
          ) : null}
          {proof?.status === "PENDING_REVIEW" &&
          phase !== "EXECUTION" &&
          (phase === "COMPLIANCE"
            ? !proof.complianceReviewed
            : proof.complianceReviewed && !proof.fraudReviewed) ? (
            <>
              <button
                disabled={locked || !confirmed || note.trim().length < 3}
                onClick={() => {
                  void act("approve");
                }}
              >
                Approuver cette revue
              </button>
              <button
                disabled={locked || !confirmed || note.trim().length < 3}
                onClick={() => {
                  void act("reject");
                }}
              >
                Refuser cette revue
              </button>
            </>
          ) : null}
          {proof?.status === "APPROVED" && phase === "EXECUTION" ? (
            <button
              disabled={locked || !confirmed || note.trim().length < 3}
              onClick={() => {
                void act("apply");
              }}
            >
              Appliquer uniquement le report
            </button>
          ) : null}
        </>
      ) : null}
      <p role="status">{message}</p>
    </section>
  );
}
