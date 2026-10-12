import { useEffect, useRef, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import { TontineRefundConsentStatus } from "./TontineRefundConsentStatus";
import { readRefundMode, type RefundContext } from "../tontine/tontine-refund-mode";
import {
  canReviewRefundInstructions,
  readRefundAssessment,
  readRefundInstruction,
  prepareRefundInstruction,
  prepareAutomaticRefundInstruction,
  reviewRefundInstruction,
  reconcileRefundInstruction,
  refundReviewAvailable,
  type RefundAssessment,
  type RefundInstruction,
  type RefundPhase,
} from "../tontine/tontine-refund-instructions";

interface Intent {
  automatic?: boolean;
  context: RefundContext;
  contribution: string;
  input: { amount: string; note: string; idempotencyKey: string };
  reference?: string;
}
export function TontineRefundInstructionsWorkspace({ session }: { session: ControlSession }) {
  const compliance = canReviewRefundInstructions(session, "COMPLIANCE"),
    fraud = canReviewRefundInstructions(session, "FRAUD");
  const scope = `${session.apiBaseUrl}:${session.accessToken}:${String(compliance)}:${String(fraud)}`;
  const current = useRef<string | null>(scope);
  current.current = scope;
  const revision = useRef(0),
    running = useRef(false);
  const [reference, setReference] = useState(""),
    [countryCode, setCountry] = useState(""),
    [environment, setEnvironment] = useState("development");
  const [phase, setPhase] = useState<RefundPhase>(compliance ? "COMPLIANCE" : "FRAUD");
  const [contribution, setContribution] = useState(""),
    [target, setTarget] = useState("");
  const [amount, setAmount] = useState(""),
    [note, setNote] = useState(""),
    [key, setKey] = useState("");
  const [decision, setDecision] = useState<"APPROVE" | "REJECT">("APPROVE"),
    [reviewNote, setReviewNote] = useState("");
  const [confirmed, setConfirmed] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [recoveryConfirmed, setRecoveryConfirmed] = useState(false);
  const [pending, setPending] = useState<Intent | null>(null);
  const [uncertainReview, setUncertainReview] = useState<RefundInstruction | null>(null);
  const [assessment, setAssessment] = useState<{
    scope: string;
    row: RefundAssessment;
    manual: boolean;
    automatic: boolean;
  } | null>(null);
  const [instruction, setInstruction] = useState<{ scope: string; row: RefundInstruction } | null>(
    null,
  );
  useEffect(() => {
    current.current = scope;
    return () => {
      current.current = null;
    };
  }, [scope]);
  const visible = instruction?.scope === scope ? instruction.row : null;
  const quote = assessment?.scope === scope ? assessment : null;
  const canPrepare =
    uncertainReview === null &&
    compliance &&
    (quote?.manual === true || quote?.automatic === true) &&
    quote.row.blockers.every((entry) =>
      ["REFUND_EXECUTION_NOT_IMPLEMENTED", "FUND_RELEASE_AUTHORIZATION_REQUIRED"].includes(entry),
    ) &&
    !quote.row.hasReceivedTurn &&
    Object.values(quote.row.checks).every((count) => count === 0);
  const amountValid =
    quote?.automatic === true ||
    (/^[1-9]\d{0,18}$/.test(amount) &&
      quote !== null &&
      BigInt(amount) <= BigInt(quote.row.amounts.principal));
  function invalidate() {
    revision.current++;
    setAssessment(null);
    setInstruction(null);
    setConfirmed(false);
    setReviewConfirmed(false);
    setRecoveryConfirmed(false);
    setError("");
  }
  async function act(
    event: SyntheticEvent,
    action: "ASSESS" | "LOAD" | "PREPARE" | "RECOVER" | "REVIEW",
  ) {
    event.preventDefault();
    if (running.current || !(compliance || fraud)) return;
    if (action === "PREPARE" && !confirmed) return;
    if (action === "RECOVER" && !recoveryConfirmed) return;
    if (action === "REVIEW" && !reviewConfirmed) return;
    if ((action === "PREPARE" || action === "RECOVER") && !compliance) return;
    if (
      action === "PREPARE" &&
      (!canPrepare ||
        (!quote.automatic &&
          (!/^[1-9]\d{0,18}$/.test(amount) ||
            BigInt(amount) > BigInt(quote.row.amounts.principal))))
    )
      return;
    if (
      action === "REVIEW" &&
      (!visible ||
        !canReviewRefundInstructions(session, phase) ||
        !refundReviewAvailable(visible, phase))
    )
      return;
    const version = revision.current;
    const context = { reference: reference.trim(), countryCode, environment: environment.trim() };
    running.current = true;
    setBusy(true);
    setError("");
    setConfirmed(false);
    setReviewConfirmed(false);
    setRecoveryConfirmed(false);
    try {
      if (action === "ASSESS") {
        const [row, mode] = await Promise.all([
          readRefundAssessment(session, context, contribution.trim()),
          readRefundMode(session, context),
        ]);
        if (current.current === scope && version === revision.current)
          setAssessment({
            scope,
            row,
            manual: mode.mode === "MANUAL",
            automatic: mode.mode === "AUTOMATIC" && mode.automaticExecutionEnabled,
          });
      } else if (action === "PREPARE" || action === "RECOVER") {
        const intent =
          action === "RECOVER"
            ? pending
            : {
                context,
                automatic: quote?.automatic === true,
                contribution: contribution.trim(),
                input: { amount, note, idempotencyKey: key },
              };
        if (!intent) return;
        setPending(intent);
        let known = intent.reference;
        try {
          const posted = intent.automatic
            ? await prepareAutomaticRefundInstruction(
                session,
                intent.context,
                intent.contribution,
                { note: intent.input.note, idempotencyKey: intent.input.idempotencyKey },
              )
            : await prepareRefundInstruction(
                session,
                intent.context,
                intent.contribution,
                intent.input,
              );
          known = posted.publicReference;
          if (current.current !== scope || version !== revision.current) return;
          const result = reconcileRefundInstruction(
            posted,
            await readRefundInstruction(
              session,
              intent.context,
              posted.publicReference,
              "COMPLIANCE",
            ),
          );
          if (current.current === scope && version === revision.current) {
            setTarget(result.publicReference);
            setInstruction({ scope, row: result });
            setPending(null);
            setAssessment(null);
          }
        } catch (failure) {
          if (current.current === scope && version === revision.current)
            setPending({ ...intent, ...(known ? { reference: known } : {}) });
          throw failure;
        }
      } else if (action === "LOAD") {
        const result = await readRefundInstruction(
          session,
          context,
          uncertainReview?.publicReference ?? pending?.reference ?? target.trim(),
          phase,
        );
        if (current.current === scope && version === revision.current) {
          if (uncertainReview) reconcileRefundInstruction(uncertainReview, result);
          if (pending?.automatic && pending.reference !== result.publicReference)
            throw new Error(
              "Reprenez la même demande automatique avec sa clé avant de confirmer le dossier.",
            );
          if (
            pending &&
            ((!pending.automatic && result.amount !== pending.input.amount) ||
              result.reason !== pending.input.note.trim() ||
              result.contributionReference !== pending.contribution)
          )
            throw new Error("Demande relue divergente");
          setInstruction({ scope, row: result });
          setTarget(result.publicReference);
          setPending(null);
          setUncertainReview(null);
        }
      } else if (visible) {
        const posted = await reviewRefundInstruction(
          session,
          context,
          visible.publicReference,
          phase,
          decision,
          reviewNote,
        );
        if (current.current !== scope || version !== revision.current) return;
        const result = reconcileRefundInstruction(
          posted,
          await readRefundInstruction(session, context, visible.publicReference, phase),
        );
        if (current.current === scope && version === revision.current) {
          setInstruction({ scope, row: result });
          setReviewNote("");
        }
      }
    } catch {
      if (current.current === scope && version === revision.current) {
        setInstruction(null);
        if (action === "REVIEW" && visible) setUncertainReview(visible);
        if (action === "ASSESS") setAssessment(null);
        setError(
          "Résultat non confirmé. Relisez l’instruction, ou reprenez explicitement la même préparation avec sa clé. Aucun paiement n’est annoncé.",
        );
      }
    } finally {
      running.current = false;
      if (current.current === scope) setBusy(false);
    }
  }
  if (!compliance && !fraud) return null;
  return (
    <section aria-labelledby="refund-instructions-title">
      <h2 id="refund-instructions-title">Instructions de remboursement Tontine</h2>
      <p>
        Préparation et décision interne uniquement dans cet écran. Le règlement manuel se consulte
        dans l’espace dédié, réservé à un opérateur indépendant. Le reçu personnel est réservé au
        bénéficiaire.
      </p>
      <fieldset disabled={busy || pending !== null || uncertainReview !== null}>
        <legend>Contexte du dossier</legend>
        <label>
          Tontine
          <input
            value={reference}
            onChange={(e) => {
              invalidate();
              setReference(e.target.value);
            }}
          />
        </label>
        <label>
          Pays
          <input
            maxLength={2}
            value={countryCode}
            onChange={(e) => {
              invalidate();
              setCountry(e.target.value.toUpperCase());
            }}
          />
        </label>
        <label>
          Environnement
          <input
            maxLength={30}
            value={environment}
            onChange={(e) => {
              invalidate();
              setEnvironment(e.target.value);
            }}
          />
        </label>
        <label>
          Rôle de revue
          <select
            value={phase}
            onChange={(e) => {
              invalidate();
              setPhase(e.target.value === "FRAUD" ? "FRAUD" : "COMPLIANCE");
            }}
          >
            {compliance ? <option value="COMPLIANCE">Conformité</option> : null}
            {fraud ? <option value="FRAUD">Fraude</option> : null}
          </select>
        </label>
      </fieldset>
      {compliance ? (
        <>
          {quote?.row.fundProtection ? (
            <p>
              Solde comptable de collecte : {quote.row.fundProtection.accountingBalance}{" "}
              {quote.row.currencyCode}. Engagements des tours :{" "}
              {quote.row.fundProtection.committedToRounds} {quote.row.currencyCode}. Déficit :{" "}
              {quote.row.fundProtection.fundingShortfall} {quote.row.currencyCode}. Crédits non
              attribués : {quote.row.fundProtection.unattributedBalance} {quote.row.currencyCode}.
              Aucune libération de fonds n’est autorisée par cette lecture.
            </p>
          ) : null}
          <form
            onSubmit={(e) => {
              void act(e, "ASSESS");
            }}
          >
            <fieldset disabled={busy || pending !== null || uncertainReview !== null}>
              <legend>Vérifier la cotisation</legend>
              <label>
                Référence cotisation
                <input
                  required
                  value={contribution}
                  onChange={(e) => {
                    invalidate();
                    setContribution(e.target.value);
                  }}
                />
              </label>
              <button type="submit">Vérifier les preuves et le mode</button>
            </fieldset>
          </form>
          {quote ? (
            <p>
              Principal vérifié : {quote.row.amounts.principal} {quote.row.currencyCode}. Frais et
              taxes : {quote.row.amounts.feesAndTaxes} {quote.row.currencyCode}.
              {canPrepare
                ? " Préparation manuelle possible, sans autorisation de paiement. Les fonds restent protégés jusqu’à une libération autorisée."
                : " Préparation bloquée : mode automatique ou revue financière/successorale requise."}
            </p>
          ) : null}
          <form
            onSubmit={(e) => {
              void act(e, "PREPARE");
            }}
          >
            <fieldset disabled={busy || pending !== null || !canPrepare}>
              <legend>Préparer une instruction sur le principal</legend>
              {quote?.automatic ? (
                <p>
                  Le montant est calculé par le serveur selon le principal restant. Aucun montant
                  libre ne sera envoyé. Les deux revues indépendantes et le vote unanime restent
                  requis.
                </p>
              ) : (
                <label>
                  Montant en unité monétaire minimale
                  <input
                    required
                    inputMode="numeric"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setConfirmed(false);
                    }}
                  />
                </label>
              )}
              <label>
                Justification
                <textarea
                  required
                  minLength={3}
                  maxLength={500}
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <label>
                Clé de demande
                <input
                  required
                  maxLength={150}
                  value={key}
                  onChange={(e) => {
                    setKey(e.target.value);
                    setConfirmed(false);
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setKey(`refund-${crypto.randomUUID()}`);
                  setConfirmed(false);
                }}
              >
                Générer une nouvelle clé
              </button>
              <label>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => {
                    setConfirmed(e.target.checked);
                  }}
                />
                Je confirme le dossier, le montant et le motif ; ce n’est pas un paiement.
              </label>
              <button
                type="submit"
                disabled={!confirmed || !key || note.trim().length < 3 || !amountValid}
              >
                Créer l’instruction
              </button>
            </fieldset>
          </form>
        </>
      ) : null}
      {pending ? (
        <form
          onSubmit={(e) => {
            void act(e, "RECOVER");
          }}
        >
          <p>
            Demande à rapprocher : {pending.input.idempotencyKey}. La même clé et le même contenu
            seront conservés.
          </p>
          <label>
            <input
              type="checkbox"
              checked={recoveryConfirmed}
              disabled={busy}
              onChange={(e) => {
                setRecoveryConfirmed(e.target.checked);
              }}
            />
            Je confirme la reprise explicite de la même préparation, sans nouveau paiement.
          </label>
          <button type="submit" disabled={busy || !recoveryConfirmed || !compliance}>
            Retrouver ou reprendre la même préparation
          </button>
        </form>
      ) : null}
      <form
        onSubmit={(e) => {
          void act(e, "LOAD");
        }}
      >
        <fieldset disabled={busy}>
          <legend>Consulter une instruction</legend>
          <label>
            Référence instruction
            <input
              required
              value={uncertainReview?.publicReference ?? pending?.reference ?? target}
              readOnly={pending !== null || uncertainReview !== null}
              onChange={(e) => {
                invalidate();
                setTarget(e.target.value);
              }}
            />
          </label>
          <button type="submit" disabled={pending !== null && !pending.reference}>
            Relire l’instruction
          </button>
        </fieldset>
      </form>
      {visible ? (
        <>
          {visible.automaticReviewNotice ? (
            <p role="status">
              Une tentative automatique non confirmée a été enregistrée le{" "}
              {visible.automaticReviewNotice.recordedAt}. Consultez le règlement avant toute reprise
              : cet incident ne prouve ni un échec ni un paiement.
            </p>
          ) : null}
          <p role="status">
            {visible.status === "APPROVED"
              ? "Décision interne approuvée — statut du paiement à consulter dans le règlement"
              : visible.status === "REJECTED"
                ? "Décision refusée"
                : "Instruction en attente de revues"}
            .
          </p>
          <p>
            {visible.amount} {visible.currencyCode} — cotisation {visible.contributionReference}.
            Motif : {visible.reason}
          </p>
          <p>
            Conformité : {visible.complianceReviewed ? "revue enregistrée" : "à traiter"}. Fraude :{" "}
            {visible.fraudReviewed ? "revue enregistrée" : "à traiter"}.
          </p>
          <TontineRefundConsentStatus instruction={visible} />
          {canReviewRefundInstructions(session, phase) && refundReviewAvailable(visible, phase) ? (
            <form
              onSubmit={(e) => {
                void act(e, "REVIEW");
              }}
            >
              <fieldset disabled={busy || pending !== null}>
                <legend>Décision {phase === "COMPLIANCE" ? "conformité" : "fraude"}</legend>
                <label>
                  Décision
                  <select
                    value={decision}
                    onChange={(e) => {
                      setDecision(e.target.value === "REJECT" ? "REJECT" : "APPROVE");
                      setReviewConfirmed(false);
                    }}
                  >
                    <option value="APPROVE">Approuver la décision interne</option>
                    <option value="REJECT">Refuser</option>
                  </select>
                </label>
                <label>
                  Motif de revue
                  <textarea
                    required
                    minLength={3}
                    maxLength={500}
                    value={reviewNote}
                    onChange={(e) => {
                      setReviewNote(e.target.value);
                      setReviewConfirmed(false);
                    }}
                  />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={reviewConfirmed}
                    onChange={(e) => {
                      setReviewConfirmed(e.target.checked);
                    }}
                  />
                  Je confirme la décision. Le serveur vérifie l’indépendance des intervenants.
                </label>
                <button type="submit" disabled={!reviewConfirmed || reviewNote.trim().length < 3}>
                  Enregistrer la revue
                </button>
              </fieldset>
            </form>
          ) : null}
        </>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
