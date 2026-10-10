import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import { acceptClientTontineReplacement, getClientTontineReplacementTerms } from "../api/tontines";
import { formatMinorAmount } from "../api/wallet";
import {
  TontineButton,
  TontineFact,
  TontineHeader,
  TontineSection,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import { tontineDate, tontineLabel } from "../services/tontine-journey";

export function TontineReplacementAcceptanceScreen({
  session,
  connectionState,
  reference,
  decisionReference,
  onBack,
}: ClientRuntime & {
  session: ClientSession;
  reference: string;
  decisionReference: string;
  onBack: () => void;
}) {
  const online = connectionState === "online";
  const action = useTontineAction(
    `${session.accessToken}:${reference}:${decisionReference}`,
    online,
  );
  const [terms, setTerms] = useState<Awaited<
    ReturnType<typeof getClientTontineReplacementTerms>
  > | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const refresh = () => {
    setConsent(false);
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    let cancelled = false;
    if (!online) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    void getClientTontineReplacementTerms(session, reference, decisionReference)
      .then((value) => {
        const preview: unknown = value.participationPreview;
        if (
          typeof preview !== "object" ||
          preview === null ||
          !("shares" in preview) ||
          !Array.isArray(preview.shares) ||
          !("obligations" in preview) ||
          !Array.isArray(preview.obligations) ||
          !("benefits" in preview) ||
          !Array.isArray(preview.benefits) ||
          !/^[a-f0-9]{64}$/.test(value.commitmentHash)
        )
          throw new Error("Participation indisponible");
        if (!cancelled) {
          setTerms(value);
          setAccepted(value.acceptance.current);
          setBlocked(false);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Cette invitation n’est plus accessible. Actualisez.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, decisionReference, online, revision]);
  const safe = online && !loading && !error && !blocked && !action.busy && !accepted;
  const accept = () => {
    if (!terms || !safe || !consent) return;
    const reviewed = terms;
    setBlocked(true);
    void action.run(
      async () => {
        const current = await getClientTontineReplacementTerms(
          session,
          reference,
          decisionReference,
        );
        if (JSON.stringify(current) !== JSON.stringify(reviewed))
          throw new Error("Les conditions ont changé. Actualisez avant d’accepter.");
        const result = await acceptClientTontineReplacement(
          session,
          reference,
          decisionReference,
          reviewed.termsVersion,
          reviewed.commitmentHash,
        );
        if (
          typeof result !== "object" ||
          result === null ||
          !("decisionReference" in result) ||
          result.decisionReference !== decisionReference ||
          !("membershipStatus" in result) ||
          result.membershipStatus !== "REPLACEMENT_PENDING"
        )
          throw new Error("Acceptation non confirmée. Actualisez avant de réessayer.");
        const persisted = await getClientTontineReplacementTerms(
          session,
          reference,
          decisionReference,
        );
        if (
          !persisted.acceptance.current ||
          persisted.acceptance.acceptedVersion !== reviewed.termsVersion
        )
          throw new Error("Acceptation persistante non confirmée. Actualisez.");
        return result;
      },
      () => {
        setAccepted(true);
        setBlocked(false);
      },
      "Conditions acceptées. Le remplacement reste soumis aux contrôles et au règlement des obligations.",
    );
  };
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <TontineHeader
        title="Invitation de remplacement"
        onBack={onBack}
        onRefresh={refresh}
        disabled={action.busy}
      />
      {loading ? <ActivityIndicator color={tontineColors.text} /> : null}
      {!online ? (
        <Text style={styles.notice}>Reconnectez-vous pour consulter et accepter les règles.</Text>
      ) : null}
      {error || action.error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error || action.error}
        </Text>
      ) : null}
      {action.notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {action.notice}
        </Text>
      ) : null}
      {terms && !loading && !error ? (
        <>
          <TontineSection title={terms.name}>
            <TontineFact label="Version des conditions" value={terms.termsVersion} />
            <TontineFact
              label="Cotisation par part"
              value={formatMinorAmount(terms.contribution.amount, terms.contribution.currencyCode)}
            />
            <TontineFact label="Fréquence" value={tontineLabel(terms.contribution.frequency)} />
            <TontineFact label="Début du groupe" value={tontineDate(terms.startDate)} />
            <TontineFact label="Rotation" value={tontineLabel(terms.rotationMethod)} />
            <TontineFact
              label="Délai de grâce"
              value={
                terms.activeRule?.gracePeriodMinutes == null
                  ? "Non défini"
                  : `${String(terms.activeRule.gracePeriodMinutes)} minutes`
              }
            />
            <TontineFact
              label="Parts partagées"
              value={terms.policies.share?.coOwnedPartsAllowed ? "Autorisées" : "Non autorisées"}
            />
            <TontineFact
              label="Nombre maximal de parts"
              value={
                terms.policies.share ? String(terms.policies.share.maxPartsPerMember) : "Non défini"
              }
            />
            <TontineFact
              label="Parts multiples"
              value={
                terms.policies.share?.multipleIndividualPartsAllowed
                  ? "Autorisées"
                  : "Non autorisées"
              }
            />
            <TontineFact
              label="Politique en cas de décès"
              value={
                terms.policies.death === null
                  ? "Non définie"
                  : {
                      FAMILY_PROTECTION: "Protection de la famille",
                      SUCCESSION_RESPONSIBILITY: "Responsabilité de la succession",
                      GROUP_CONTINUITY: "Continuité du groupe",
                    }[terms.policies.death.policy]
              }
            />
            <TontineFact
              label="Cotisations après décès"
              value={
                terms.policies.death === null
                  ? "Non définies"
                  : {
                      WAIVE: "Renonciation selon les règles",
                      GROUP_SOLIDARITY: "Solidarité du groupe",
                      SUCCESSION_CONTINUES: "Poursuite par la succession",
                      REPLACEMENT: "Remplacement encadré",
                    }[terms.policies.death.contributionAfterDeath]
              }
            />
            <TontineFact
              label="Accord collectif sur les changements"
              value={
                terms.policies.governance?.memberApprovalRequiredForMaterialChanges
                  ? "Requis"
                  : "Selon les règles applicables"
              }
            />
            <TontineFact
              label="Politique de retard"
              value={terms.activeRule?.latePolicyRef ?? "Non définie"}
            />
            <TontineFact
              label="Politique de remplacement"
              value={terms.activeRule?.replacementPolicyRef ?? "Non définie"}
            />
            <TontineFact
              label="Politique de versement"
              value={terms.activeRule?.payoutPolicyRef ?? "Non définie"}
            />
            <Text style={styles.subtitle}>
              L’acceptation ne transfère aucun fonds et ne termine pas le remplacement. Les
              montants, parts et échéances repris doivent être contrôlés avant l’exécution. Aucune
              cotisation passée ne vous est réattribuée.
            </Text>
          </TontineSection>
          <TontineSection title="Participation envisagée">
            {terms.participationPreview.shares.map((share) => (
              <TontineFact
                key={share.publicReference}
                label={`Part ${String(share.shareNumber)}`}
                value={`${String(share.allocationBps / 100)} % · ${share.payoutMode === "SHARED" ? "part partagée" : "part individuelle"}`}
              />
            ))}
            {terms.participationPreview.obligations.map((item) => (
              <TontineFact
                key={item.publicReference}
                label={`Tour ${String(item.roundNumber)} · ${tontineDate(item.dueAt)}`}
                value={formatMinorAmount(item.amountDue, terms.contribution.currencyCode)}
              />
            ))}
            <TontineFact
              label="Total des échéances présentées"
              value={formatMinorAmount(
                terms.participationPreview.totalDue,
                terms.contribution.currencyCode,
              )}
            />
            {terms.participationPreview.benefits.map((item) => (
              <TontineFact
                key={item.roundNumber}
                label={`Tour bénéficiaire ${String(item.roundNumber)} · ${tontineDate(item.dueAt)}`}
                value={`${String(item.allocationBps / 100)} % du brut prévu de ${formatMinorAmount(item.expectedGrossAmount, terms.contribution.currencyCode)}`}
              />
            ))}
            <Text style={styles.subtitle}>
              Le brut prévu dépend de l’encaissement des cotisations. Ce n’est pas un montant net
              garanti : les frais et contrôles de versement restent applicables.
            </Text>
            <Text style={styles.subtitle}>
              Seules les échéances futures non engagées sont présentées. Aucun transfert ni
              versement n’est garanti par cet aperçu ; les contrôles collectifs et financiers
              restent obligatoires.
            </Text>
          </TontineSection>
          <TontineButton
            secondary={!consent}
            disabled={!safe}
            onPress={() => {
              setConsent((value) => !value);
            }}
          >
            {consent
              ? "J’ai lu les conditions — accord sélectionné"
              : "J’ai lu et j’accepte les conditions"}
          </TontineButton>
          <TontineButton disabled={!safe || !consent} onPress={accept}>
            Confirmer mon acceptation
          </TontineButton>
        </>
      ) : null}
    </ScrollView>
  );
}
