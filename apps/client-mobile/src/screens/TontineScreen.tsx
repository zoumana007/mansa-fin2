import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  acceptClientTontineInvitation,
  listClientTontineInvitations,
  listClientTontines,
  listClientTontineReplacementInvitations,
  type ClientTontineInvitation,
  type ClientTontineSummary,
} from "../api/tontines";
import { getClientProfileOverview } from "../api/profile";
import { formatMinorAmount } from "../api/wallet";
import {
  TontineButton,
  TontineHeader,
  TontineSection,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { MansaIcon } from "../components/MansaIcon";
import { useTontineAction } from "../hooks/useTontineAction";
import { tontineDate, tontineLabel } from "../services/tontine-journey";
import { TontineDetailScreen } from "./TontineDetailScreen";
import { TontineCreationScreen } from "./TontineCreationScreen";
import { TontineReplacementAcceptanceScreen } from "./TontineReplacementAcceptanceScreen";

export function TontineScreen({
  session,
  connectionState,
  onBack,
}: ClientRuntime & { onBack: () => void }) {
  const [revision, setRevision] = useState(0);
  const [replacement, setReplacement] = useState<{
    scope: string;
    reference: string;
    decisionReference: string;
  } | null>(null);
  const [creationScope, setCreationScope] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<{
    scope: string;
    groups: ClientTontineSummary[];
    invitations: ClientTontineInvitation[];
    replacements: Awaited<ReturnType<typeof listClientTontineReplacementInvitations>>;
    handle: string | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<{ scope: string; group: ClientTontineSummary } | null>(
    null,
  );
  const scope =
    session === null
      ? "signed-out"
      : JSON.stringify([session.apiBaseUrl, session.accessToken, session.payerWalletId]);
  const online = session !== null && connectionState === "online";
  const action = useTontineAction(scope, online);
  const refresh = () => {
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    let cancelled = false;
    setLoading(true);
    setError("");
    void Promise.all([
      listClientTontines(session),
      listClientTontineInvitations(session),
      listClientTontineReplacementInvitations(session),
      getClientProfileOverview(session).catch(() => null),
    ])
      .then(([groups, invitations, replacements, profile]) => {
        if (!cancelled)
          setSnapshot({
            scope,
            groups,
            invitations,
            replacements,
            handle: profile?.profile?.mansaIdentifier ?? null,
          });
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Impossible de charger vos tontines. Réessayez après avoir vérifié votre connexion.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, connectionState, scope, revision]);
  const data = snapshot?.scope === scope ? snapshot : null;
  if (replacement?.scope === scope && session !== null)
    return (
      <TontineReplacementAcceptanceScreen
        key={`${scope}:${replacement.decisionReference}`}
        session={session}
        connectionState={connectionState}
        reference={replacement.reference}
        decisionReference={replacement.decisionReference}
        onBack={() => {
          setReplacement(null);
          refresh();
        }}
      />
    );
  if (creationScope === scope && session !== null)
    return (
      <TontineCreationScreen
        key={`creation:${scope}:${session.payerWalletId}`}
        session={session}
        connectionState={connectionState}
        onBack={() => {
          setCreationScope(null);
          refresh();
        }}
        onCreated={(group) => {
          setCreationScope(null);
          setSelected({ scope, group });
          refresh();
        }}
      />
    );
  if (selected?.scope === scope && session !== null)
    return (
      <TontineDetailScreen
        key={`${scope}:${selected.group.publicReference}`}
        session={session}
        connectionState={connectionState}
        group={selected.group}
        ownHandle={data?.handle ?? null}
        onBack={() => {
          setSelected(null);
          refresh();
        }}
      />
    );
  return (
    <View style={styles.screen}>
      <TontineHeader
        title="Tontine"
        onBack={onBack}
        onRefresh={refresh}
        disabled={!online || loading || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Épargner ensemble.</Text>
        <Text style={styles.subtitle}>
          Vos parts, vos échéances et vos versements, au même endroit.
        </Text>
        {data?.replacements.map((invitation) => (
          <TontineButton
            key={invitation.decisionReference}
            secondary
            disabled={!online || loading || action.busy}
            onPress={() => {
              setReplacement({
                scope,
                reference: invitation.tontineReference,
                decisionReference: invitation.decisionReference,
              });
            }}
          >{`Remplacement · ${invitation.name}`}</TontineButton>
        ))}
        <TontineButton
          disabled={!online || loading || action.busy}
          onPress={() => {
            setCreationScope(scope);
          }}
        >
          Créer une tontine
        </TontineButton>
        {!online ? (
          <Text accessibilityLiveRegion="polite" style={styles.subtitle}>
            {session === null
              ? "Connectez-vous pour retrouver vos tontines."
              : "Vous êtes hors ligne. Les actions financières sont désactivées."}
          </Text>
        ) : null}
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Chargement des tontines"
            color={tontineColors.accent}
          />
        ) : null}
        {error || action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || action.error}
          </Text>
        ) : null}
        {action.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {action.notice}
          </Text>
        ) : null}
        {data === null ? null : (
          <>
            {data.invitations.length > 0 ? (
              <TontineSection title="Invitations">
                {data.invitations.map((invitation) => (
                  <View key={invitation.publicReference} style={styles.row}>
                    <Text style={styles.heading}>{invitation.tontine.name}</Text>
                    <Text style={styles.subtitle}>
                      {formatMinorAmount(
                        invitation.tontine.contributionAmount,
                        invitation.tontine.currencyCode,
                      )}{" "}
                      · {tontineLabel(invitation.tontine.frequency)}
                    </Text>
                    <Text style={styles.subtitle}>
                      Invitation valable jusqu’au {tontineDate(invitation.expiresAt)}. Les règles
                      restent à accepter après l’invitation.
                    </Text>
                    <TontineButton
                      disabled={!online || action.busy}
                      onPress={() => {
                        if (session !== null)
                          void action.run(
                            () =>
                              acceptClientTontineInvitation(session, invitation.publicReference),
                            refresh,
                            "Invitation acceptée. Ouvrez la tontine pour consulter ses règles.",
                          );
                      }}
                    >
                      Accepter l’invitation
                    </TontineButton>
                  </View>
                ))}
              </TontineSection>
            ) : null}
            <TontineSection title="Mes tontines">
              {data.groups.length === 0 ? (
                <Text style={styles.subtitle}>
                  Vous ne participez pas encore à une tontine. Vos invitations apparaîtront ici.
                </Text>
              ) : (
                data.groups.map((group) => (
                  <MotionPressable
                    key={group.publicReference}
                    accessibilityLabel={`Ouvrir la tontine ${group.name}`}
                    disabled={action.busy}
                    onPress={() => {
                      setSelected({ scope, group });
                    }}
                    style={styles.row}
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                      }}
                    >
                      <Text style={[styles.heading, { flex: 1 }]}>{group.name}</Text>
                      <MansaIcon name="chevronRight" color={tontineColors.muted} />
                    </View>
                    <Text style={styles.subtitle}>
                      {formatMinorAmount(group.contributionAmount, group.currencyCode)} par part ·{" "}
                      {tontineLabel(group.frequency)}
                    </Text>
                    <Text style={{ color: tontineColors.accent, fontSize: 13 }}>
                      {tontineLabel(group.status)}
                    </Text>
                  </MotionPressable>
                ))
              )}
            </TontineSection>
          </>
        )}
      </ScrollView>
    </View>
  );
}
