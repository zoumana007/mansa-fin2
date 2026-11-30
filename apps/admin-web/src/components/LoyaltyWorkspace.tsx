"use client";
import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  canCreateLoyalty,
  createLoyaltyProgram,
  listLoyaltyPrograms,
  transitionLoyaltyProgram,
  type LoyaltyProgramSummary,
} from "../loyalty/loyalty-control-client";

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "La fidélité est indisponible.";
}
export function LoyaltyWorkspace({ session }: { session: ControlSession }) {
  const [programs, setPrograms] = useState<LoyaltyProgramSummary[]>([]);
  const [code, setCode] = useState("");
  const [countryCode, setCountryCode] = useState("ML");
  const [name, setName] = useState("");
  const [termsVersion, setTermsVersion] = useState("1");
  const [requiresConsent, setRequiresConsent] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const load = useCallback(async () => {
    setPrograms(await listLoyaltyPrograms(session));
  }, [session]);
  useEffect(() => {
    void load().catch((error: unknown) => {
      setFeedback(errorMessage(error));
    });
  }, [load]);
  async function create(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setFeedback("Indiquez une justification d’au moins trois caractères.");
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      await createLoyaltyProgram(session, {
        code: code.trim().toUpperCase(),
        countryCode: countryCode.toUpperCase(),
        name: name.trim(),
        reason: reason.trim(),
        requiresConsent,
        termsVersion: termsVersion.trim(),
        type: "POINTS",
      });
      await load();
      setFeedback("Programme de fidélité créé en brouillon et audité.");
    } catch (error) {
      setFeedback(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  async function transition(
    program: LoyaltyProgramSummary,
    action: "submit" | "review" | "activate" | "pause",
  ) {
    if (reason.trim().length < 3) {
      setFeedback("Indiquez une justification avant la transition.");
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      await transitionLoyaltyProgram(session, program.id, action, reason.trim());
      await load();
      setFeedback("Transition du programme enregistrée et auditée.");
    } catch (error) {
      setFeedback(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="workspace" aria-labelledby="loyalty-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Mansa Control</p>
          <h2 id="loyalty-title">Gouvernance fidélité</h2>
        </div>
      </div>
      <p>
        Les Points restent distincts du wallet. Cette interface ne permet ni crédit manuel ni
        cashback : les règles, budgets et financements dédiés restent requis.
      </p>
      <div className="capability-layout">
        <form className="trace-card auth-form" onSubmit={(event) => void create(event)}>
          <label htmlFor="loyalty-code">Code programme</label>
          <input
            id="loyalty-code"
            maxLength={100}
            required
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
            }}
          />
          <label htmlFor="loyalty-country">Pays</label>
          <input
            id="loyalty-country"
            maxLength={2}
            required
            value={countryCode}
            onChange={(event) => {
              setCountryCode(event.target.value);
            }}
          />
          <label htmlFor="loyalty-name">Nom</label>
          <input
            id="loyalty-name"
            maxLength={160}
            required
            value={name}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
          <label htmlFor="loyalty-terms">Version des conditions</label>
          <input
            id="loyalty-terms"
            maxLength={100}
            required
            value={termsVersion}
            onChange={(event) => {
              setTermsVersion(event.target.value);
            }}
          />
          <label>
            <input
              checked={requiresConsent}
              type="checkbox"
              onChange={(event) => {
                setRequiresConsent(event.target.checked);
              }}
            />{" "}
            Consentement explicite requis
          </label>
          <label htmlFor="loyalty-reason">Justification d’audit</label>
          <input
            id="loyalty-reason"
            minLength={3}
            required
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <button disabled={!canCreateLoyalty(session) || pending} type="submit">
            Créer le brouillon Points
          </button>
        </form>
        <div className="trace-card">
          <h3>Programmes gouvernés</h3>
          <ul className="trace-list">
            {programs.map((program) => (
              <li key={program.id}>
                <strong>
                  {program.name} · {program.countryCode}
                </strong>
                <br />
                {program.status} · conditions v{program.termsVersion}
                <div className="actions">
                  {program.status === "DRAFT" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(program, "submit")}
                    >
                      Soumettre
                    </button>
                  ) : null}
                  {program.status === "REVIEW" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(program, "review")}
                    >
                      Revoir
                    </button>
                  ) : null}
                  {program.status === "SCHEDULED" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(program, "activate")}
                    >
                      Activer
                    </button>
                  ) : null}
                  {program.status === "ACTIVE" || program.status === "SCHEDULED" ? (
                    <button
                      disabled={pending}
                      type="button"
                      onClick={() => void transition(program, "pause")}
                    >
                      Suspendre
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {feedback === null ? null : <p role="status">{feedback}</p>}
    </section>
  );
}
