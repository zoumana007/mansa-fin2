import { useEffect, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, Text, TextInput, View } from "react-native";
import { ClientModal as Modal } from "../components/ClientModal";
import DateTimePicker from "@react-native-community/datetimepicker";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  inviteClientTontineMember,
  listClientSentTontineInvitations,
  revokeClientTontineInvitation,
  type ClientSentTontineInvitation,
} from "../api/tontines";
import {
  TontineButton,
  TontineHeader,
  TontineSection,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import { tontineDate } from "../services/tontine-journey";
import { tontineInvitationInput } from "../services/tontine-invitations";

export function TontineInvitationsScreen({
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
  const action = useTontineAction(`${session.accessToken}:${reference}`, online);
  const [invitations, setInvitations] = useState<ClientSentTontineInvitation[]>([]);
  const [handle, setHandle] = useState("");
  const [expiration, setExpiration] = useState<Date | null>(null);
  const [picker, setPicker] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [validation, setValidation] = useState("");
  const [review, setReview] = useState<ReturnType<typeof tontineInvitationInput> | null>(null);
  const [revoke, setRevoke] = useState<ClientSentTontineInvitation | null>(null);
  const refresh = () => {
    setReview(null);
    setRevoke(null);
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    let cancelled = false;
    setLoading(online);
    setError("");
    setInvitations([]);
    if (online)
      void listClientSentTontineInvitations(session, reference)
        .then((value) => {
          if (!cancelled) setInvitations(value);
        })
        .catch(() => {
          if (!cancelled) setError("Impossible de charger les invitations.");
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    return () => {
      cancelled = true;
    };
  }, [session, reference, revision, online]);
  const safe = online && !loading && !action.busy && error === "";
  const datePicker = (
    <DateTimePicker
      value={expiration ?? new Date()}
      mode="date"
      display={Platform.OS === "ios" ? "spinner" : "default"}
      minimumDate={new Date()}
      themeVariant="dark"
      onDismiss={() => {
        setPicker(false);
      }}
      onValueChange={(_event, date) => {
        const selected = new Date(date);
        selected.setHours(23, 59, 59, 0);
        setExpiration(selected);
        setReview(null);
        setValidation("");
        if (Platform.OS !== "ios") setPicker(false);
      }}
    />
  );
  return (
    <View style={styles.screen}>
      <TontineHeader
        title="Invitations"
        onBack={onBack}
        onRefresh={refresh}
        disabled={!online || loading || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.subtitle}>
          L’invitation ne vaut pas adhésion : chaque personne doit accepter les règles et satisfaire
          les contrôles d’identité.
        </Text>
        {!online ? (
          <Text style={styles.error}>Les invitations nécessitent une connexion.</Text>
        ) : null}
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Chargement des invitations"
            color={tontineColors.accent}
          />
        ) : null}
        {error || action.error || validation ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || action.error || validation}
          </Text>
        ) : null}
        {action.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {action.notice}
          </Text>
        ) : null}
        <TontineSection title="Inviter une personne">
          <TextInput
            accessibilityLabel="Identifiant Mansa du destinataire"
            placeholder="@identifiant"
            placeholderTextColor={tontineColors.muted}
            value={handle}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={31}
            editable={safe && review === null}
            onChangeText={(value) => {
              setHandle(value);
              setReview(null);
              setValidation("");
            }}
            style={{
              color: tontineColors.text,
              backgroundColor: tontineColors.surface,
              borderRadius: 12,
              padding: 14,
              minHeight: 48,
            }}
          />
          <TontineButton
            secondary
            disabled={!safe || review !== null}
            onPress={() => {
              setPicker(true);
            }}
          >
            {expiration === null
              ? "Choisir l’expiration"
              : `Expiration : ${expiration.toLocaleDateString("fr-FR")}`}
          </TontineButton>
          {review === null ? (
            <TontineButton
              disabled={!safe}
              onPress={() => {
                try {
                  if (expiration === null) throw new Error("Choisissez une expiration.");
                  setReview(tontineInvitationInput(handle, expiration));
                  setValidation("");
                } catch (cause) {
                  setValidation(
                    cause instanceof Error ? cause.message : "Vérifiez les informations.",
                  );
                }
              }}
            >
              Vérifier l’invitation
            </TontineButton>
          ) : (
            <>
              <Text style={styles.subtitle}>
                Inviter @{review.recipientHandle} jusqu’au {tontineDate(review.expiresAt)}.
              </Text>
              <TontineButton
                disabled={!safe}
                onPress={() => {
                  void action.run(
                    async () => {
                      const input = tontineInvitationInput(
                        review.recipientHandle,
                        new Date(review.expiresAt),
                      );
                      await inviteClientTontineMember(session, reference, input);
                      return listClientSentTontineInvitations(session, reference);
                    },
                    (value) => {
                      setInvitations(value);
                      setReview(null);
                      setHandle("");
                    },
                    "Invitation confirmée par le serveur.",
                  );
                }}
              >
                Envoyer l’invitation
              </TontineButton>
              <TontineButton
                secondary
                disabled={action.busy}
                onPress={() => {
                  setReview(null);
                }}
              >
                Modifier
              </TontineButton>
            </>
          )}
        </TontineSection>
        <TontineSection title="Invitations en attente">
          {invitations.length === 0 && !loading ? (
            <Text style={styles.subtitle}>Aucune invitation en attente.</Text>
          ) : null}
          {invitations.map((item) => (
            <View key={item.publicReference} style={styles.row}>
              <Text style={styles.heading}>
                {item.recipient.profile?.firstName ?? "Destinataire"}
              </Text>
              <Text style={styles.subtitle}>
                {item.recipient.profile?.mansaIdentifier === null || item.recipient.profile === null
                  ? "Identifiant non disponible"
                  : `@${item.recipient.profile.mansaIdentifier}`}{" "}
                · expire le {tontineDate(item.expiresAt)}
              </Text>
              <TontineButton
                secondary
                disabled={!safe}
                onPress={() => {
                  setRevoke(item);
                }}
              >
                Révoquer l’invitation
              </TontineButton>
            </View>
          ))}
          {revoke === null ? null : (
            <>
              <Text style={styles.subtitle}>
                Révoquer l’invitation de {revoke.recipient.profile?.firstName ?? "cette personne"} ?
              </Text>
              <TontineButton
                disabled={!safe}
                onPress={() => {
                  void action.run(
                    async () => {
                      const result = await revokeClientTontineInvitation(
                        session,
                        reference,
                        revoke.publicReference,
                      );
                      if (result.publicReference !== revoke.publicReference)
                        throw new Error("Invalid revocation confirmation");
                      return listClientSentTontineInvitations(session, reference);
                    },
                    (value) => {
                      setInvitations(value);
                      setRevoke(null);
                    },
                    "Invitation révoquée.",
                  );
                }}
              >
                Confirmer la révocation
              </TontineButton>
              <TontineButton
                secondary
                disabled={action.busy}
                onPress={() => {
                  setRevoke(null);
                }}
              >
                Annuler
              </TontineButton>
            </>
          )}
        </TontineSection>
      </ScrollView>
      {picker && Platform.OS !== "ios" ? datePicker : null}
      <Modal
        visible={picker && Platform.OS === "ios"}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPicker(false);
        }}
      >
        <View
          style={{ flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#000000AA" }}
        >
          <View
            style={{
              backgroundColor: tontineColors.surface,
              padding: 20,
              borderRadius: 20,
              gap: 16,
            }}
          >
            <Text accessibilityRole="header" style={styles.heading}>
              Expiration de l’invitation
            </Text>
            {datePicker}
            <TontineButton
              onPress={() => {
                setPicker(false);
              }}
            >
              Terminer
            </TontineButton>
          </View>
        </View>
      </Modal>
    </View>
  );
}
