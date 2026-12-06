"use client";

import {
  startAuthentication,
  type PublicKeyCredentialRequestOptionsJSON,
} from "@simplewebauthn/browser";
import { useState, type SyntheticEvent } from "react";

import { visibleAdminSections } from "../auth/access-policy";
import { loginControl, stepUpControlWithPasskey } from "../auth/control-auth-client";
import type { ControlSession } from "../auth/control-session";
import { EnvironmentBadge } from "./EnvironmentBadge";
import { KycWorkspace } from "./KycWorkspace";
import { LedgerWorkspace } from "./LedgerWorkspace";
import { PaymentWorkspace } from "./PaymentWorkspace";
import { RbacWorkspace } from "./RbacWorkspace";
import { SupportWorkspace } from "./SupportWorkspace";
import { BeneficiaryReportsWorkspace } from "./BeneficiaryReportsWorkspace";
import { InternalTransferPricingWorkspace } from "./InternalTransferPricingWorkspace";
import { RequestExpiryWorkspace } from "./RequestExpiryWorkspace";
import { ScheduledRetryWorkspace } from "./ScheduledRetryWorkspace";
import { ScheduledReconciliationWorkspace } from "./ScheduledReconciliationWorkspace";
import { TransferTraceWorkspace } from "./TransferTraceWorkspace";
import { CapabilityConfigurationWorkspace } from "./CapabilityConfigurationWorkspace";
import { MansaPlusWorkspace } from "./MansaPlusWorkspace";
import { LoyaltyWorkspace } from "./LoyaltyWorkspace";
import { AddressModeWorkspace } from "./AddressModeWorkspace";
import { SavingsReconciliationWorkspace } from "./SavingsReconciliationWorkspace";
import { SubscriptionLegalEntityWorkspace } from "./SubscriptionLegalEntityWorkspace";
import { SubscriptionCreditNoteWorkspace } from "./SubscriptionCreditNoteWorkspace";
import { TontineIncidentEvidenceWorkspace } from "./TontineIncidentEvidenceWorkspace";
import { TontineDisputeWorkspace } from "./TontineDisputeWorkspace";
import { TontineRefundModeWorkspace } from "./TontineRefundModeWorkspace";
import { TontineRefundInstructionsWorkspace } from "./TontineRefundInstructionsWorkspace";
import { TontineRefundSettlementWorkspace } from "./TontineRefundSettlementWorkspace";
import { TontineRoundReplanWorkspace } from "./TontineRoundReplanWorkspace";
import { TontineDeferredRoundWorkspace } from "./TontineDeferredRoundWorkspace";
import { TontineReducedPayoutWorkspace } from "./TontineReducedPayoutWorkspace";
import { TontineCompletionWorkspace } from "./TontineCompletionWorkspace";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";
const deviceIdentifierKey = "mansa-control-device-id:v1";

function deviceIdentifier(): string {
  const existing = window.localStorage.getItem(deviceIdentifierKey);
  if (existing) return existing;
  const identifier = window.crypto.randomUUID();
  window.localStorage.setItem(deviceIdentifierKey, identifier);
  return identifier;
}

export function LockedAdminShell() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [session, setSession] = useState<ControlSession | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sections = session ? visibleAdminSections(session.access) : [];
  const isAuthorized = session?.access.mfaVerified === true;

  async function submitLogin(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const nextSession = await loginControl(apiBaseUrl, {
        email,
        password,
        device: {
          identifier: deviceIdentifier(),
          name: "MANSA Control Web",
          operatingSystem: window.navigator.platform,
          applicationVersion: "web",
        },
      });
      setSession(nextSession);
      setPassword("");
    } catch {
      setError("Connexion impossible. Vérifiez vos identifiants et la disponibilité de l’API.");
    } finally {
      setPending(false);
    }
  }

  async function verifyPasskey() {
    if (!session) return;
    setPending(true);
    setError(null);
    try {
      const nextSession = await stepUpControlWithPasskey(session, async (options) =>
        startAuthentication({
          optionsJSON: options as PublicKeyCredentialRequestOptionsJSON,
        }),
      );
      setSession(nextSession);
    } catch {
      setError("La vérification passkey a échoué ou a été annulée.");
    } finally {
      setPending(false);
    }
  }

  function disconnect() {
    setSession(null);
    setPassword("");
    setError(null);
  }

  return (
    <main className="shell">
      <header className="header">
        <div>
          <p className="eyebrow">Mansa</p>
          <h1>Administration</h1>
        </div>
        <EnvironmentBadge environment="development" />
      </header>

      {!session ? (
        <section className="access-card" aria-labelledby="access-title">
          <p className="status">Accès verrouillé</p>
          <h2 id="access-title">Connexion administrateur</h2>
          <p>
            Le portail exige une session administrative valide puis une vérification passkey. Aucun
            module ni aucune donnée ne sont chargés avant ces contrôles.
          </p>
          <form
            className="auth-form"
            onSubmit={(event) => {
              void submitLogin(event);
            }}
          >
            <label htmlFor="email">Adresse e-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
              }}
            />
            <label htmlFor="password">Mot de passe</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
              }}
            />
            <button type="submit" disabled={pending}>
              {pending ? "Connexion…" : "Continuer"}
            </button>
          </form>
        </section>
      ) : !isAuthorized ? (
        <section className="access-card" aria-labelledby="step-up-title">
          <p className="status">Second facteur requis</p>
          <h2 id="step-up-title">Confirmez votre passkey</h2>
          <p>
            Le mot de passe est validé. Utilisez maintenant une passkey enregistrée pour
            déverrouiller les fonctions correspondant à vos permissions.
          </p>
          <div className="actions">
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                void verifyPasskey();
              }}
            >
              {pending ? "Vérification…" : "Vérifier la passkey"}
            </button>
            <button className="secondary" type="button" disabled={pending} onClick={disconnect}>
              Annuler
            </button>
          </div>
        </section>
      ) : (
        <section className="access-card" aria-labelledby="authorized-title">
          <p className="status status-ok">Accès renforcé confirmé</p>
          <h2 id="authorized-title">Modules autorisés</h2>
          <p>La navigation est calculée à partir des permissions retournées par l’API.</p>
          <button className="secondary" type="button" onClick={disconnect}>
            Se déconnecter
          </button>
        </section>
      )}

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      <nav aria-label="Navigation administrative autorisée">
        {sections.length === 0 ? (
          <p className="empty">Aucune section visible sans permission explicite.</p>
        ) : (
          <ul>
            {sections.map((section) => (
              <li key={section}>{section}</li>
            ))}
          </ul>
        )}
      </nav>

      {isAuthorized && session.access.permissions.has("support.operator.read") ? (
        <SupportWorkspace session={session} />
      ) : null}

      {isAuthorized && session.access.permissions.has("kyc.read") ? (
        <KycWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.completion.execute") ? (
        <TontineCompletionWorkspace
          key={`completion:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.cancellation.execute") ? (
        <TontineCompletionWorkspace
          key={`cancellation:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
          kind="cancellation"
        />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.archive.execute") ? (
        <TontineCompletionWorkspace
          key={`archive:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
          kind="archive"
        />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.compliance.review") ? (
        <TontineRefundModeWorkspace
          key={`refund:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}
      {isAuthorized &&
      ["tontine.compliance.review", "tontine.fraud.review", "tontine.round.replan.apply"].some(
        (permission) => session.access.permissions.has(permission),
      ) ? (
        <TontineDeferredRoundWorkspace
          key={`deferred-round:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}
      {isAuthorized &&
      ["tontine.compliance.review", "tontine.fraud.review", "tontine.payout.reduced.execute"].some(
        (permission) => session.access.permissions.has(permission),
      ) ? (
        <TontineReducedPayoutWorkspace session={session} />
      ) : null}
      {isAuthorized &&
      (session.access.permissions.has("tontine.compliance.review") ||
        session.access.permissions.has("tontine.fraud.review")) ? (
        <TontineRefundInstructionsWorkspace
          key={`refund-instructions:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.compliance.review") ? (
        <TontineIncidentEvidenceWorkspace
          key={`${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.refund.execute") ? (
        <TontineRefundSettlementWorkspace
          key={`refund-settlement:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.compliance.review") ? (
        <TontineRoundReplanWorkspace
          key={`round-replan:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}
      {isAuthorized && session.access.permissions.has("tontine.admin.resolve_dispute") ? (
        <TontineDisputeWorkspace
          key={`${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}

      {isAuthorized && session.access.permissions.has("rbac.role.read") ? (
        <RbacWorkspace session={session} />
      ) : null}

      {isAuthorized && session.access.permissions.has("ledger.account.read") ? (
        <LedgerWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("ledger.audit.read") ? (
        <SavingsReconciliationWorkspace
          key={`savings:${session.apiBaseUrl}:${session.accessToken}`}
          session={session}
        />
      ) : null}

      {isAuthorized && session.access.permissions.has("payment.read") ? (
        <PaymentWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("transfer.beneficiary-report.read") ? (
        <BeneficiaryReportsWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("capability.definition.read") ? (
        <CapabilityConfigurationWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("address_mode.read") ? (
        <AddressModeWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("mansa_plus.snapshot.read") ? (
        <MansaPlusWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("loyalty.program.read") ? (
        <LoyaltyWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("subscription.legal_entity.read") ? (
        <SubscriptionLegalEntityWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("subscription.credit_note.read") ? (
        <SubscriptionCreditNoteWorkspace session={session} />
      ) : null}
      {isAuthorized && session.access.permissions.has("transfer.pricing.manage") ? (
        <InternalTransferPricingWorkspace session={session} />
      ) : null}
      {isAuthorized &&
      session.access.mfaVerified &&
      session.access.permissions.has("transfer.request-expiry.manage") ? (
        <RequestExpiryWorkspace session={session} />
      ) : null}
      {isAuthorized &&
      session.access.mfaVerified &&
      session.access.permissions.has("transfer.scheduled-retry.manage") ? (
        <ScheduledRetryWorkspace session={session} />
      ) : null}
      {isAuthorized &&
      session.access.mfaVerified &&
      session.access.permissions.has("transfer.scheduled-reconciliation.manage") ? (
        <ScheduledReconciliationWorkspace session={session} />
      ) : null}
      {isAuthorized &&
      session.access.permissions.has("transfer.read") &&
      session.access.permissions.has("transfer.audit.read") ? (
        <TransferTraceWorkspace session={session} />
      ) : null}
    </main>
  );
}
