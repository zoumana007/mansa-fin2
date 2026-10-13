import { useEffect, useRef, useState } from "react";
import type { ControlSession } from "../auth/control-session";
import { TontineReducedPayoutFacts } from "./TontineReducedPayoutFacts";
import { requestRoundReplan, type RoundReplanDecision } from "../tontine/tontine-round-replan";
import {
  assertReducedPlanPreparation,
  canReadReducedPayout,
  formatReducedAmount,
  performReducedIntent,
  readReducedForDecision,
  readReducedPayout,
  reconcileReducedIntent,
  reducedPhases,
  type ReducedIntent,
  type ReducedPhase,
  type ReducedView,
} from "../tontine/tontine-reduced-payout";

/** Reset the entire flow on identity, MFA, API or privilege change; ignore late responses from the old flow. */
export function TontineReducedPayoutWorkspace({ session }: { session: ControlSession }) {
  if (!reducedPhases.some((phase) => canReadReducedPayout(session, phase))) return null;
  const key = `${session.apiBaseUrl}:${session.accessToken}:${String(session.access.authenticated)}:${String(session.access.mfaVerified)}:${[...session.access.permissions].sort().join(",")}`;
  return <ReducedPayoutFlow key={key} session={session} />;
}
function ReducedPayoutFlow({ session }: { session: ControlSession }) {
  const available = reducedPhases.filter((phase) => canReadReducedPayout(session, phase));
  const [phase, setPhase] = useState<ReducedPhase>(available[0] ?? "COMPLIANCE");
  const [reference, setReference] = useState("");
  const [country, setCountry] = useState("");
  const [environment, setEnvironment] = useState("development");
  const [round, setRound] = useState("1");
  const [preparation, setPreparation] = useState("");
  const [note, setNote] = useState("");
  const [plan, setPlan] = useState<RoundReplanDecision | null>(null);
  const [view, setView] = useState<ReducedView | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<ReducedIntent | null>(null);
  const [message, setMessage] = useState("");
  const running = useRef(false);
  const alive = useRef(true);
  const pendingRef = useRef<ReducedIntent | null>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const locked = busy || pending !== null;
  function change(update: () => void) {
    if (running.current || pendingRef.current !== null) return;
    update();
    setPlan(null);
    setView(null);
    setConfirmed(false);
    setNote("");
    setMessage("");
  }
  async function act(
    operation: "plan" | "read" | "prepare" | "approve" | "reject" | "execute" | "reconcile",
  ) {
    const mutation = ["prepare", "approve", "reject", "execute"].includes(operation);
    if (
      running.current ||
      !canReadReducedPayout(session, phase) ||
      (mutation && (!confirmed || pendingRef.current !== null || note.trim().length < 3))
    )
      return;
    const context = { reference: reference.trim(), countryCode: country, environment };
    let intent: ReducedIntent | null = null;
    if (operation === "prepare" && phase === "COMPLIANCE" && plan?.status === "APPROVED")
      intent = { kind: "prepare", phase, plan };
    else if (
      (operation === "approve" || operation === "reject") &&
      phase !== "EXECUTION" &&
      view?.preparation.status === "PENDING_REVIEW"
    )
      intent = {
        kind: "review",
        phase,
        preparation: view.preparation,
        approve: operation === "approve",
      };
    else if (
      operation === "execute" &&
      phase === "EXECUTION" &&
      view?.preparation.status === "APPROVED" &&
      view.settlement === null
    )
      intent = { kind: "execute", phase, preparation: view.preparation };
    if (mutation && intent === null) return;
    if (pendingRef.current !== null && operation !== "reconcile") return;
    running.current = true;
    setBusy(true);
    setConfirmed(false);
    setMessage("");
    if (intent !== null) {
      pendingRef.current = intent;
      setPending(intent);
    }
    try {
      if (operation === "plan") {
        const found = await requestRoundReplan(session, context, Number(round), "read");
        if (
          found === null ||
          !("payload" in found) ||
          !["APPROVED", "EXECUTED"].includes(found.status) ||
          found.payload.mode !== "REDUCED_PAYOUT"
        )
          throw new Error("Consentement réduit absent.");
        const dossier = await readReducedForDecision(session, context, found.publicReference);
        if (dossier !== null) assertReducedPlanPreparation(found, dossier);
        if (!alive.current) return;
        setPlan(found);
        setView(dossier === null ? null : { preparation: dossier, settlement: null });
        if (dossier !== null) setPreparation(dossier.publicReference);
        setMessage(
          found.status === "EXECUTED"
            ? "Consentement déjà exécuté. Consultez la preuve avec le rôle Exécution ; ne préparez rien à nouveau."
            : dossier === null
              ? "Consentement approuvé relu. La préparation ne déplace aucun fonds."
              : "Dossier persistant retrouvé sans nouvelle préparation.",
        );
      } else if (operation === "reconcile" && pendingRef.current !== null) {
        const result = await reconcileReducedIntent(session, context, pendingRef.current);
        if (!alive.current) return;
        if (result.view !== null) {
          setView(result.view);
          setPreparation(result.view.preparation.publicReference);
        }
        if (result.confirmed) {
          pendingRef.current = null;
          setPending(null);
          setPlan(null);
          setMessage(
            result.view !== null && result.view.settlement !== null
              ? "Versement confirmé dans le Ledger. Aucun nouvel envoi."
              : "État persistant rapproché. Aucun nouvel envoi.",
          );
        } else
          setMessage(
            "Résultat toujours incertain. Une lecture non payée ou un dossier absent ne prouve pas l’échec de la demande ; aucun nouvel envoi n’est autorisé.",
          );
      } else if (intent !== null) {
        const result = await performReducedIntent(session, context, intent, note);
        if (!alive.current) return;
        setView(result);
        setPreparation(result.preparation.publicReference);
        setPlan(null);
        pendingRef.current = null;
        setPending(null);
        setMessage(
          result.settlement !== null
            ? "Versement réduit confirmé dans le Ledger. Les reçus personnels sont disponibles dans le Client."
            : intent.kind === "prepare"
              ? "Préparation persistante confirmée. Un autre opérateur doit réaliser la première revue."
              : "Nouvelle revue persistante confirmée. Aucun paiement par cette revue.",
        );
      } else if (operation === "read") {
        const result = await readReducedPayout(session, context, preparation.trim(), phase);
        if (!alive.current) return;
        setView(result);
        setPlan(null);
        setMessage(
          result.settlement !== null
            ? "Versement déjà confirmé : aucune nouvelle exécution possible."
            : "Dossier relu. Confirmez explicitement l’action correspondant à votre rôle.",
        );
      }
    } catch {
      if (alive.current)
        setMessage(
          pendingRef.current !== null
            ? "Action non confirmée. Aucun nouvel envoi automatique : rapprochez le résultat par lecture. Vérifiez aussi les permissions et la séparation des opérateurs."
            : "Lecture refusée ou preuve incohérente. Vérifiez le contexte, la référence, les droits et les migrations.",
        );
    } finally {
      running.current = false;
      if (alive.current) setBusy(false);
    }
  }
  const proof = view?.preparation;
  const settlement = view?.settlement ?? null;
  const terminal = settlement !== null || proof?.status === "REJECTED";
  const reviewAvailable =
    proof?.status === "PENDING_REVIEW" &&
    (phase === "COMPLIANCE"
      ? !proof.complianceReviewed
      : phase === "FRAUD" && proof.complianceReviewed && !proof.fraudReviewed);
  const executeAvailable =
    phase === "EXECUTION" && proof?.status === "APPROVED" && view?.settlement === null;
  const prepareAvailable =
    phase === "COMPLIANCE" && plan?.status === "APPROVED" && proof === undefined;
  const actionAvailable = prepareAvailable || reviewAvailable || executeAvailable;
  return (
    <section className="control-workspace" aria-label="Versement réduit Tontine" aria-busy={busy}>
      <h2>Versement réduit après remboursement</h2>
      <p>
        Consentement unanime, préparation distincte, puis deux nouvelles revues. Le préparateur, les
        membres, le proposant, les reviewers et l’exécuteur doivent respecter la séparation des
        rôles.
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
              change(() => {
                setPhase(event.target.value as ReducedPhase);
              });
            }}
          >
            {available.map((item) => (
              <option key={item} value={item}>
                {item === "COMPLIANCE" ? "Conformité" : item === "FRAUD" ? "Fraude" : "Exécution"}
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
              change(() => {
                setReference(event.target.value);
              });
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
              change(() => {
                setCountry(event.target.value.toUpperCase());
              });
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
              change(() => {
                setEnvironment(event.target.value);
              });
            }}
          />
        </label>
        <label>
          Dossier réduit
          <input
            disabled={locked}
            value={preparation}
            onChange={(event) => {
              change(() => {
                setPreparation(event.target.value);
              });
            }}
          />
        </label>
        <button type="submit" disabled={locked || !preparation}>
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
                change(() => {
                  setRound(event.target.value);
                });
              }}
            />
          </label>
          <button
            type="button"
            disabled={locked}
            onClick={() => {
              void act("plan");
            }}
          >
            Consulter le consentement et rechercher sa préparation
          </button>
        </>
      ) : null}
      {plan !== null && proof === undefined ? (
        <dl>
          <dt>Consentement</dt>
          <dd>{plan.publicReference}</dd>
          <dt>Brut initial</dt>
          <dd>{formatReducedAmount(plan.payload.originalGross, plan.payload.currencyCode)}</dd>
          <dt>Principal remboursé</dt>
          <dd>{formatReducedAmount(plan.payload.refundedPrincipal, plan.payload.currencyCode)}</dd>
          <dt>Brut réduit, avant frais</dt>
          <dd>{formatReducedAmount(plan.payload.remainingGross, plan.payload.currencyCode)}</dd>
          <dt>Empreinte du consentement</dt>
          <dd>
            <code>{plan.payload.snapshotHash}</code>
          </dd>
        </dl>
      ) : null}
      {view === null ? null : <TontineReducedPayoutFacts view={view} />}
      {actionAvailable && !terminal ? (
        <>
          <label>
            Justification
            <textarea
              maxLength={500}
              disabled={locked}
              value={note}
              onChange={(event) => {
                if (!running.current && pendingRef.current === null) {
                  setNote(event.target.value);
                  setConfirmed(false);
                }
              }}
            />
          </label>
          <label>
            <input
              type="checkbox"
              disabled={locked}
              checked={confirmed}
              onChange={(event) => {
                if (!running.current && pendingRef.current === null)
                  setConfirmed(event.target.checked);
              }}
            />
            {executeAvailable
              ? "Je confirme le brut réduit, les frais, le net et les parts affichés. Cette action débite la collecte et crédite les bénéficiaires."
              : "Je confirme cette préparation ou cette nouvelle revue, sans paiement."}
          </label>
          {prepareAvailable ? (
            <button
              type="button"
              disabled={locked || !confirmed || note.trim().length < 3}
              onClick={() => {
                void act("prepare");
              }}
            >
              Préparer le dossier réduit
            </button>
          ) : null}
          {reviewAvailable ? (
            <>
              <button
                type="button"
                disabled={locked || !confirmed || note.trim().length < 3}
                onClick={() => {
                  void act("approve");
                }}
              >
                Approuver cette nouvelle revue
              </button>
              <button
                type="button"
                disabled={locked || !confirmed || note.trim().length < 3}
                onClick={() => {
                  void act("reject");
                }}
              >
                Refuser cette nouvelle revue
              </button>
            </>
          ) : null}
          {executeAvailable ? (
            <button
              type="button"
              disabled={locked || !confirmed || note.trim().length < 3}
              onClick={() => {
                void act("execute");
              }}
            >
              Exécuter le versement réduit une seule fois
            </button>
          ) : null}
        </>
      ) : null}
      {pending === null ? null : (
        <>
          <p role="alert">
            Résultat non confirmé. Le contexte est verrouillé et aucun nouvel envoi n’est autorisé.
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void act("reconcile");
            }}
          >
            Rapprocher le résultat sans nouvel envoi
          </button>
        </>
      )}
      <p role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}
