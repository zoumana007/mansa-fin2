"use client";

import { useCallback, useEffect, useState, type SyntheticEvent } from "react";

import type { ControlSession } from "../auth/control-session";
import {
  canWriteSubscriptionLegalEntities,
  listSubscriptionLegalEntities,
  saveSubscriptionLegalEntity,
  type SubscriptionLegalEntity,
} from "../subscriptions/legal-entity-control-client";

export function SubscriptionLegalEntityWorkspace({ session }: { session: ControlSession }) {
  const [items, setItems] = useState<SubscriptionLegalEntity[]>([]);
  const [ownerType, setOwnerType] = useState("MANSA");
  const [ownerReference, setOwnerReference] = useState("mansa");
  const [countryCode, setCountryCode] = useState("ML");
  const [legalName, setLegalName] = useState("");
  const [taxIdentifier, setTaxIdentifier] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [legalMentions, setLegalMentions] = useState("");
  const [active, setActive] = useState(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const load = useCallback(async () => {
    setItems(await listSubscriptionLegalEntities(session));
  }, [session]);
  useEffect(() => {
    void load().catch(() => {
      setFeedback("Les entités légales sont indisponibles.");
    });
  }, [load]);

  async function save(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setFeedback(null);
    try {
      await saveSubscriptionLegalEntity(session, {
        ownerType: ownerType.trim(),
        ownerReference: ownerReference.trim(),
        countryCode: countryCode.trim().toUpperCase(),
        legalName: legalName.trim(),
        taxIdentifier: taxIdentifier.trim() || null,
        address: {
          street: street.trim(),
          city: city.trim(),
          postalCode: postalCode.trim(),
          countryCode: countryCode.trim().toUpperCase(),
        },
        legalMentions: legalMentions.trim() || null,
        active,
      });
      await load();
      setFeedback("Entité légale enregistrée. Elle ne s’appliquera qu’aux prochaines factures.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Enregistrement impossible.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="workspace" aria-labelledby="subscription-legal-title">
      <div className="workspace-heading">
        <div>
          <p className="eyebrow">Mansa Control</p>
          <h2 id="subscription-legal-title">Émetteurs légaux des factures</h2>
        </div>
      </div>
      <p>
        Configurez l’identité utilisée pour les futures factures d’abonnement. Toute facture déjà
        émise reste figée avec son snapshot et son empreinte.
      </p>
      <form className="trace-card auth-form" onSubmit={(event) => void save(event)}>
        <label htmlFor="legal-owner-type">Type d’émetteur</label>
        <input
          id="legal-owner-type"
          maxLength={40}
          required
          value={ownerType}
          onChange={(event) => {
            setOwnerType(event.target.value);
          }}
        />
        <label htmlFor="legal-owner-reference">Référence interne</label>
        <input
          id="legal-owner-reference"
          maxLength={100}
          required
          value={ownerReference}
          onChange={(event) => {
            setOwnerReference(event.target.value);
          }}
        />
        <label htmlFor="legal-country">Pays ISO</label>
        <input
          id="legal-country"
          maxLength={2}
          pattern="[A-Za-z]{2}"
          required
          value={countryCode}
          onChange={(event) => {
            setCountryCode(event.target.value);
          }}
        />
        <label htmlFor="legal-name">Raison sociale</label>
        <input
          id="legal-name"
          maxLength={200}
          required
          value={legalName}
          onChange={(event) => {
            setLegalName(event.target.value);
          }}
        />
        <label htmlFor="legal-tax">Identifiant fiscal</label>
        <input
          id="legal-tax"
          maxLength={100}
          value={taxIdentifier}
          onChange={(event) => {
            setTaxIdentifier(event.target.value);
          }}
        />
        <label htmlFor="legal-street">Adresse</label>
        <input
          id="legal-street"
          required
          value={street}
          onChange={(event) => {
            setStreet(event.target.value);
          }}
        />
        <label htmlFor="legal-city">Ville</label>
        <input
          id="legal-city"
          required
          value={city}
          onChange={(event) => {
            setCity(event.target.value);
          }}
        />
        <label htmlFor="legal-postal">Code postal</label>
        <input
          id="legal-postal"
          value={postalCode}
          onChange={(event) => {
            setPostalCode(event.target.value);
          }}
        />
        <label htmlFor="legal-mentions">Mentions légales</label>
        <textarea
          id="legal-mentions"
          maxLength={2000}
          value={legalMentions}
          onChange={(event) => {
            setLegalMentions(event.target.value);
          }}
        />
        <label>
          <input
            checked={active}
            type="checkbox"
            onChange={(event) => {
              setActive(event.target.checked);
            }}
          />{" "}
          Utiliser pour les prochaines factures
        </label>
        <button disabled={!canWriteSubscriptionLegalEntities(session) || pending} type="submit">
          {pending ? "Enregistrement…" : "Enregistrer l’émetteur"}
        </button>
      </form>
      {feedback === null ? null : <p className="status">{feedback}</p>}
      <div className="trace-list">
        {items.map((item) => (
          <article className="trace-card" key={item.id}>
            <h3>
              {item.countryCode} · {item.legalName}
            </h3>
            <p>
              {item.ownerType} / {item.ownerReference} · {item.active ? "actif" : "inactif"}
            </p>
            <p>
              {typeof item.address.street === "string" ? item.address.street : ""} ·{" "}
              {typeof item.address.city === "string" ? item.address.city : ""}
            </p>
          </article>
        ))}
      </div>
    </section>
  );
}
