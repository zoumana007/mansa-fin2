"use client";

import { useCallback, useEffect, useState, type SyntheticEvent } from "react";

import type { ControlSession } from "../auth/control-session";
import {
  canManageCapabilityRules,
  createControlCapabilityDraft,
  listControlCapabilityDefinitions,
  listControlCapabilityRules,
  transitionControlCapabilityRule,
  updateControlCapabilityPresentation,
  type CapabilityClientPresentation,
  type ControlCapabilityDefinition,
  type ControlCapabilityRule,
} from "../capability/capability-control-client";

const presentationLabels: Record<CapabilityClientPresentation, string> = {
  COMING_SOON: "Bientôt disponible",
  CUSTOM_MESSAGE: "Message personnalisé",
  STANDARD: "Message standard",
  UNAVAILABLE: "Indisponible",
};

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "La configuration est indisponible.";
}

export function CapabilityConfigurationWorkspace({ session }: { session: ControlSession }) {
  const [definitions, setDefinitions] = useState<ControlCapabilityDefinition[]>([]);
  const [rules, setRules] = useState<ControlCapabilityRule[]>([]);
  const [capabilityKey, setCapabilityKey] = useState("");
  const [ruleId, setRuleId] = useState("");
  const [presentation, setPresentation] = useState<CapabilityClientPresentation>("STANDARD");
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const canManage = canManageCapabilityRules(session);

  const loadRules = useCallback(
    async (key: string) => {
      if (key === "") return;
      const nextRules = await listControlCapabilityRules(session, key);
      setRules(nextRules);
      const draft = nextRules.find((rule) => rule.status === "DRAFT");
      const selected = draft ?? nextRules[0];
      if (selected === undefined) {
        setRuleId("");
        return;
      }
      setRuleId(selected.id);
      setPresentation(selected.clientPresentation);
      setMessage(selected.clientMessage ?? "");
    },
    [session],
  );

  useEffect(() => {
    void listControlCapabilityDefinitions(session)
      .then((items) => {
        setDefinitions(items);
        if (items[0] !== undefined) setCapabilityKey(items[0].key);
      })
      .catch((error: unknown) => {
        setFeedback(errorMessage(error));
      });
  }, [session]);

  useEffect(() => {
    void loadRules(capabilityKey).catch((error: unknown) => {
      setFeedback(errorMessage(error));
    });
  }, [capabilityKey, loadRules]);

  const selectedDefinition = definitions.find((definition) => definition.key === capabilityKey);
  const selectedRule = rules.find((rule) => rule.id === ruleId);

  async function createDraft() {
    if (capabilityKey === "" || reason.trim().length < 3) {
      setFeedback("Indiquez une justification d’au moins trois caractères.");
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      const publishedRule = rules.find((rule) => rule.status === "PUBLISHED");
      await createControlCapabilityDraft(session, {
        capabilityKey,
        ...(publishedRule === undefined ? {} : { copyFromRuleId: publishedRule.id }),
        reason: reason.trim(),
      });
      await loadRules(capabilityKey);
      setFeedback("Brouillon créé. Configurez son affichage puis soumettez-le à validation.");
    } catch (error) {
      setFeedback(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  async function savePresentation(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ruleId === "" || reason.trim().length < 3) {
      setFeedback("Sélectionnez un brouillon et indiquez une justification.");
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      await updateControlCapabilityPresentation(session, ruleId, {
        clientPresentation: presentation,
        ...(presentation === "CUSTOM_MESSAGE" ? { clientMessage: message.trim() } : {}),
        reason: reason.trim(),
      });
      await loadRules(capabilityKey);
      setFeedback("Présentation client enregistrée dans le brouillon.");
    } catch (error) {
      setFeedback(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  async function transition(action: "submit" | "approve" | "publish") {
    if (ruleId === "" || reason.trim().length < 3) return;
    setPending(true);
    setFeedback(null);
    try {
      await transitionControlCapabilityRule(session, ruleId, action, reason.trim());
      await loadRules(capabilityKey);
      setFeedback("Transition enregistrée et auditée.");
    } catch (error) {
      setFeedback(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="capability-configuration-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Mansa Control</p>
          <h2 id="capability-configuration-title">Disponibilité des modules client</h2>
        </div>
      </div>
      <p>
        Cette configuration modifie ce que le client voit ; elle n’autorise jamais seule une
        opération financière, réglementée ou partenaire.
      </p>
      <div className="capability-layout">
        <div className="trace-card">
          <label htmlFor="capability-definition">Module</label>
          <select
            id="capability-definition"
            value={capabilityKey}
            onChange={(event) => {
              setCapabilityKey(event.target.value);
            }}
          >
            {definitions.map((definition) => (
              <option key={definition.key} value={definition.key}>
                {definition.key}
              </option>
            ))}
          </select>
          {selectedDefinition === undefined ? null : <p>{selectedDefinition.description}</p>}
          <button disabled={!canManage || pending} type="button" onClick={() => void createDraft()}>
            Créer un brouillon sûr
          </button>
        </div>
        <form className="trace-card auth-form" onSubmit={(event) => void savePresentation(event)}>
          <label htmlFor="capability-rule">Version</label>
          <select
            id="capability-rule"
            value={ruleId}
            onChange={(event) => {
              setRuleId(event.target.value);
            }}
          >
            <option value="">Aucun brouillon disponible</option>
            {rules.map((rule) => (
              <option key={rule.id} value={rule.id}>
                v{rule.version} · {rule.status}
              </option>
            ))}
          </select>
          <label htmlFor="capability-presentation">Ce que voit le client</label>
          <select
            disabled={selectedRule?.status !== "DRAFT"}
            id="capability-presentation"
            value={presentation}
            onChange={(event) => {
              setPresentation(event.target.value as CapabilityClientPresentation);
            }}
          >
            {Object.entries(presentationLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          {presentation === "CUSTOM_MESSAGE" ? (
            <>
              <label htmlFor="capability-message">Message client</label>
              <textarea
                id="capability-message"
                maxLength={280}
                required
                value={message}
                onChange={(event) => {
                  setMessage(event.target.value);
                }}
              />
            </>
          ) : null}
          <label htmlFor="capability-reason">Justification d’audit</label>
          <input
            id="capability-reason"
            minLength={3}
            required
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
          <button
            disabled={!canManage || pending || selectedRule?.status !== "DRAFT"}
            type="submit"
          >
            Enregistrer l’affichage
          </button>
          <div className="actions">
            <button
              disabled={pending || selectedRule?.status !== "DRAFT"}
              type="button"
              onClick={() => void transition("submit")}
            >
              Soumettre
            </button>
            <button
              disabled={pending || selectedRule?.status !== "REVIEW"}
              type="button"
              onClick={() => void transition("approve")}
            >
              Approuver
            </button>
            <button
              disabled={pending || selectedRule?.status !== "APPROVED"}
              type="button"
              onClick={() => void transition("publish")}
            >
              Publier
            </button>
          </div>
        </form>
      </div>
      {feedback === null ? null : <p role="status">{feedback}</p>}
    </section>
  );
}
