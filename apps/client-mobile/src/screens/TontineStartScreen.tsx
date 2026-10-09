import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import { getClientTontineStartReadiness, type ClientTontineStartReadiness } from "../api/tontines";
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
import { tontineDate } from "../services/tontine-journey";
import {
  confirmTontineStart,
  tontineCanStart,
  tontineStartRequirements,
  tontineRequirementReady,
} from "../services/tontine-start";

export function TontineStartScreen({
  session,
  connectionState,
  reference,
  onBack,
}: ClientRuntime & {
  session: ClientSession;
  reference: string;
  onBack: () => void;
}) {
  const online = connectionState === "online";
  const [data, setData] = useState<ClientTontineStartReadiness | null>(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const action = useTontineAction(`${session.accessToken}:${reference}`, online);
  const refresh = () => {
    setConfirmed(false);
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    let cancelled = false;
    setData(null);
    setConfirmed(false);
    setLoading(online);
    setError("");
    if (online)
      void getClientTontineStartReadiness(session, reference)
        .then((value) => {
          if (!cancelled) {
            setData(value);
            setAttempted(false);
          }
        })
        .catch(() => {
          if (!cancelled) setError("Impossible de vérifier les conditions de démarrage.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    return () => {
      cancelled = true;
    };
  }, [session, reference, online, revision]);
  const ready = data !== null && tontineCanStart(data, reference);
  const safe = online && !loading && !action.busy && error === "";
  return (
    <View style={styles.screen}>
      <TontineHeader
        title="Démarrer la tontine"
        onBack={onBack}
        onRefresh={refresh}
        disabled={!online || loading || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.subtitle}>
          Le démarrage crée le calendrier et les obligations de cotisation. Il ne débite pas votre
          compte.
        </Text>
        {!online ? (
          <Text style={styles.error}>Reconnectez-vous pour vérifier les conditions.</Text>
        ) : null}
        {loading ? (
          <ActivityIndicator
            color={tontineColors.accent}
            accessibilityLabel="Vérification des conditions"
          />
        ) : null}
        {error || action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || action.error}
          </Text>
        ) : null}
        {attempted ? (
          <Text style={styles.subtitle}>
            Une demande a été envoyée. Actualisez pour vérifier son résultat avant toute nouvelle
            tentative. Si la tontine est active, revenez au calendrier.
          </Text>
        ) : null}
        {data !== null && data.tontineReference === reference ? (
          <>
            <TontineSection title="Calendrier prévu">
              <TontineFact
                label="Départ"
                value={data.startDate === null ? "À définir" : tontineDate(data.startDate)}
              />
              <TontineFact label="Tours" value={String(data.estimatedRoundCount)} />
              <TontineFact label="Membres actifs" value={String(data.activeMemberCount)} />
              <TontineFact
                label="Parts actives / configurées"
                value={`${String(data.participationShares.activeCount)} / ${String(data.participationShares.configuredCount)}`}
              />
              <TontineFact
                label="Montant brut par tour"
                value={formatMinorAmount(data.expectedGrossAmountPerRound, data.currencyCode)}
              />
            </TontineSection>
            <TontineSection title="Conditions obligatoires">
              {tontineStartRequirements.map(([key, label]) => (
                <TontineFact
                  key={key}
                  label={label}
                  value={tontineRequirementReady(data.requirements, key) ? "Prêt" : "À compléter"}
                />
              ))}
            </TontineSection>
            <Text style={styles.subtitle}>
              Les montants individuels et leurs frais seront confirmés avant chaque cotisation. Les
              votes de rotation requis doivent être exécutés avant le démarrage.
            </Text>
            {data.status === "ACTIVE" ? (
              <TontineButton onPress={onBack}>Voir le calendrier</TontineButton>
            ) : (
              <>
                <TontineButton
                  secondary
                  disabled={!safe || !ready || attempted}
                  onPress={() => {
                    setConfirmed((value) => !value);
                  }}
                >
                  {confirmed ? "Conditions relues et confirmées" : "J’ai relu les conditions"}
                </TontineButton>
                <TontineButton
                  disabled={!safe || !ready || !confirmed || attempted}
                  onPress={() => {
                    setAttempted(true);
                    void action.run(
                      () => confirmTontineStart(session, reference, undefined, data),
                      () => {
                        onBack();
                      },
                    );
                  }}
                >
                  Confirmer le démarrage
                </TontineButton>
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
