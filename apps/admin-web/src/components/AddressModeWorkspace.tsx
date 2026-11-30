"use client";

import { useCallback, useEffect, useState, type SyntheticEvent } from "react";
import type { ControlSession } from "../auth/control-session";
import {
  canCreateAddressModes,
  createAddressModeDraft,
  listAddressModes,
  transitionAddressMode,
  type AddressModeConfiguration,
} from "../address-mode/address-mode-control-client";

export function AddressModeWorkspace({ session }: { session: ControlSession }) {
  const [items, setItems] = useState<AddressModeConfiguration[]>([]);
  const [countryCode, setCountryCode] = useState("ML");
  const [manualEntryEnabled, setManualEntryEnabled] = useState(true);
  const [mapSelectionEnabled, setMapSelectionEnabled] = useState(false);
  const [mapStyleUrl, setMapStyleUrl] = useState("");
  const [mapAttribution, setMapAttribution] = useState("");
  const [sourceReference, setSourceReference] = useState("");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const load = useCallback(async () => {
    setItems(await listAddressModes(session));
  }, [session]);
  useEffect(() => {
    void load().catch(() => {
      setFeedback("Configurations géographiques indisponibles.");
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
      await createAddressModeDraft(session, {
        countryCode: countryCode.trim().toUpperCase(),
        manualEntryEnabled,
        mapSelectionEnabled,
        ...(mapStyleUrl.trim() === "" ? {} : { mapStyleUrl: mapStyleUrl.trim() }),
        ...(mapAttribution.trim() === "" ? {} : { mapAttribution: mapAttribution.trim() }),
        ...(sourceReference.trim() === "" ? {} : { sourceReference: sourceReference.trim() }),
        reason: reason.trim(),
      });
      await load();
      setFeedback(
        "Brouillon créé. Il doit être soumis, approuvé puis publié par des personnes distinctes.",
      );
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Création impossible.");
    } finally {
      setPending(false);
    }
  }

  async function transition(
    item: AddressModeConfiguration,
    action: "submit" | "approve" | "publish",
  ) {
    if (reason.trim().length < 3) {
      setFeedback("Indiquez une justification avant la transition.");
      return;
    }
    setPending(true);
    setFeedback(null);
    try {
      await transitionAddressMode(session, item.id, action, reason.trim());
      await load();
      setFeedback("Transition enregistrée et auditée.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Transition impossible.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="address-mode-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Mansa Control</p>
          <h2 id="address-mode-title">Modes d’adresse et cartes</h2>
        </div>
      </div>
      <p>
        La carte est fournie uniquement par un style HTTPS public approuvé. Aucun jeton, aucune clé
        fournisseur et aucune localisation individuelle ne sont configurés ici.
      </p>
      <form className="trace-card auth-form" onSubmit={(event) => void create(event)}>
        <label htmlFor="address-country">Pays ISO</label>
        <input
          id="address-country"
          maxLength={2}
          pattern="[A-Za-z]{2}"
          value={countryCode}
          onChange={(event) => {
            setCountryCode(event.target.value);
          }}
          required
        />
        <label>
          <input
            checked={manualEntryEnabled}
            type="checkbox"
            onChange={(event) => {
              setManualEntryEnabled(event.target.checked);
            }}
          />{" "}
          Saisie manuelle autorisée
        </label>
        <label>
          <input
            checked={mapSelectionEnabled}
            type="checkbox"
            onChange={(event) => {
              setMapSelectionEnabled(event.target.checked);
            }}
          />{" "}
          Sélection cartographique autorisée
        </label>
        <label htmlFor="map-style">URL du style MapLibre HTTPS</label>
        <input
          id="map-style"
          type="url"
          value={mapStyleUrl}
          onChange={(event) => {
            setMapStyleUrl(event.target.value);
          }}
          required={mapSelectionEnabled}
        />
        <label htmlFor="map-attribution">Attribution cartographique</label>
        <input
          id="map-attribution"
          value={mapAttribution}
          onChange={(event) => {
            setMapAttribution(event.target.value);
          }}
        />
        <label htmlFor="map-source">Référence de source</label>
        <input
          id="map-source"
          value={sourceReference}
          onChange={(event) => {
            setSourceReference(event.target.value);
          }}
        />
        <label htmlFor="address-reason">Justification d’audit</label>
        <input
          id="address-reason"
          minLength={3}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
          }}
          required
        />
        <button disabled={!canCreateAddressModes(session) || pending} type="submit">
          Créer un brouillon
        </button>
      </form>
      {feedback === null ? null : <p className="status">{feedback}</p>}
      <div className="trace-list">
        {items.map((item) => (
          <article className="trace-card" key={item.id}>
            <h3>
              {item.countryCode} · v{item.version} · {item.status}
            </h3>
            <p>
              Saisie manuelle : {item.manualEntryEnabled ? "oui" : "non"} · Carte :{" "}
              {item.mapSelectionEnabled ? "oui" : "non"}
            </p>
            {item.mapStyleUrl === null ? null : (
              <p className="breakable">Style : {item.mapStyleUrl}</p>
            )}
            <div className="actions">
              {item.status === "DRAFT" ? (
                <button
                  disabled={pending || !session.access.permissions.has("address_mode.submit")}
                  onClick={() => void transition(item, "submit")}
                  type="button"
                >
                  Soumettre
                </button>
              ) : null}
              {item.status === "REVIEW" ? (
                <button
                  disabled={pending || !session.access.permissions.has("address_mode.approve")}
                  onClick={() => void transition(item, "approve")}
                  type="button"
                >
                  Approuver
                </button>
              ) : null}
              {item.status === "APPROVED" ? (
                <button
                  disabled={pending || !session.access.permissions.has("address_mode.publish")}
                  onClick={() => void transition(item, "publish")}
                  type="button"
                >
                  Publier
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
