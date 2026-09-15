import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import * as Contacts from "expo-contacts";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import { resolveMansaPhoneContacts } from "../api/profile";
import type { MansaPhoneContact } from "../api/profile";
import {
  createClientBeneficiary,
  getClientBeneficiaries,
  reportClientBeneficiary,
  updateClientBeneficiary,
} from "../api/transfers";
import type { ClientBeneficiary } from "../api/transfers";
import { getWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";
export function BeneficiariesScreen({
  session,
  connectionState,
  onSendToRecipient,
}: ClientRuntime & { onSendToRecipient: (recipientHandle: string) => void }) {
  const [items, setItems] = useState<ClientBeneficiary[]>([]);
  const [handle, setHandle] = useState("");
  const [nicknameById, setNicknameById] = useState<Record<string, string>>({});
  const [reportReasonById, setReportReasonById] = useState<Record<string, string>>({});
  const [mansaContacts, setMansaContacts] = useState<MansaPhoneContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (session !== null && connectionState === "online") setItems(await getClientBeneficiaries(session));
  }, [connectionState, session]);
  useEffect(() => {
    void load().catch(() => {
      setError("Bénéficiaires indisponibles.");
    });
  }, [load]);
  if (session === null || connectionState !== "online")
    return <ContentState state="empty" message="Les bénéficiaires nécessitent une connexion." />;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GlassPanel>
        <Text accessibilityRole="header" style={styles.title}>Bénéficiaires</Text>
        <Text style={styles.body}>
        Recherchez vos contacts déjà sur Mansa. Le répertoire n’est ni enregistré ni partagé avec
        un tiers.
        </Text>
      </GlassPanel>
      <ActionButton
        accessibilityHint="Demande l’autorisation puis recherche les contacts déjà sur Mansa"
        disabled={loadingContacts}
        onPress={() => {
          void (async () => {
            setLoadingContacts(true);
            setError(null);
            try {
              const permission = await Contacts.requestPermissionsAsync();
              if (!permission.granted) {
                setError("L’accès aux contacts est nécessaire pour cette recherche.");
                return;
              }
              const deviceContacts = await Contacts.Contact.getAll({ limit: 500 });
              const phoneGroups = await Promise.all(
                deviceContacts.map((contact) => contact.getPhones()),
              );
              const phoneNumbers = [
                ...new Set(
                  phoneGroups.flatMap((phoneNumbersForContact) =>
                    phoneNumbersForContact.flatMap((phoneNumber) =>
                      phoneNumber.number === undefined ? [] : [phoneNumber.number],
                    ),
                  ),
                ),
              ].slice(0, 500);
              if (phoneNumbers.length === 0) {
                setMansaContacts([]);
                setError("Aucun numéro de téléphone n’a été trouvé dans vos contacts.");
                return;
              }
              const wallet = await getWalletContext(session);
              setMansaContacts(
                await resolveMansaPhoneContacts(session, phoneNumbers, wallet.countryCode),
              );
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : "Recherche des contacts impossible.");
            } finally {
              setLoadingContacts(false);
            }
          })();
        }}
      >
        {loadingContacts ? "Recherche en cours…" : "Trouver mes contacts Mansa"}
      </ActionButton>
      {mansaContacts.map((contact) => (
        <View key={contact.mansaIdentifier} style={styles.card}>
          <Text style={styles.heading}>
            {contact.firstName} {contact.lastNameMasked} · sur Mansa
          </Text>
          <Text selectable style={styles.body}>{contact.phoneNumber}</Text>
          <ActionButton
            accessibilityHint={`Prépare un transfert vers ${contact.firstName}`}
            onPress={() => {
              onSendToRecipient(contact.mansaIdentifier);
            }}
          >
            Envoyer
          </ActionButton>
        </View>
      ))}
      <Text style={styles.sectionTitle}>Ajouter un bénéficiaire</Text>
      <TextInput accessibilityLabel="Identifiant Mansa du bénéficiaire" value={handle} onChangeText={setHandle} placeholder="Identifiant Mansa" placeholderTextColor={colors.textMuted} style={styles.input} />
      <ActionButton
        accessibilityHint="Enregistre un bénéficiaire Mansa vérifié"
        onPress={() => {
          void createClientBeneficiary(session, { recipientHandle: handle })
            .then(load)
            .catch(() => {
              setError("Ajout impossible.");
            });
        }}
      >
        Ajouter
      </ActionButton>
      {error === null ? null : <ContentState state="error" message={error} />}{" "}
      {items.map((item) => (
        <View key={item.id} style={styles.card}>
          <Text style={styles.heading}>
            {item.nickname ??
              item.recipient.profile?.firstName ??
              item.recipient.profile?.mansaIdentifier}
          </Text>
          <Text style={styles.status}>{item.status}</Text>
          <Text style={styles.body}>
            Dernier transfert :{" "}
            {item.lastTransferAt === null
              ? "aucun"
              : new Date(item.lastTransferAt).toLocaleDateString("fr-FR")}
          </Text>
          <Text style={styles.body}>Moyen disponible : {item.availableTransferMethods.join(", ")}</Text>
          <TextInput
            accessibilityLabel="Surnom du bénéficiaire"
            onChangeText={(value) => {
              setNicknameById((current) => ({ ...current, [item.id]: value }));
            }}
            placeholder="Surnom facultatif"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={nicknameById[item.id] ?? item.nickname ?? ""}
          />
          <ActionButton
            accessibilityHint="Enregistre le surnom de ce bénéficiaire"
            onPress={() => {
              const nickname = (nicknameById[item.id] ?? item.nickname ?? "").trim();
              if (nickname.length === 0) return;
              void updateClientBeneficiary(session, item.id, { nickname })
                .then(load)
                .catch(() => {
                  setError("Modification impossible.");
                });
            }}
            variant="secondary"
          >
            Enregistrer le surnom
          </ActionButton>
          <ActionButton
            accessibilityHint="Ajoute ou retire ce bénéficiaire des favoris"
            onPress={() => {
              void updateClientBeneficiary(session, item.id, { isFavorite: !item.isFavorite })
                .then(load)
                .catch(() => {
                  setError("Modification impossible.");
                });
            }}
          >
            {item.isFavorite ? "Retirer des favoris" : "Favori"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Masque ce bénéficiaire"
            onPress={() => {
              void updateClientBeneficiary(session, item.id, {
                status: item.status === "HIDDEN" ? "ACTIVE" : "HIDDEN",
              })
                .then(load)
                .catch(() => {
                  setError("Modification impossible.");
                });
            }}
            variant="secondary"
          >
            {item.status === "HIDDEN" ? "Afficher" : "Masquer"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Bloque ce bénéficiaire"
            onPress={() => {
              void updateClientBeneficiary(session, item.id, { status: "BLOCKED" })
                .then(load)
                .catch(() => {
                  setError("Modification impossible.");
                });
            }}
            variant="secondary"
          >
            Bloquer
          </ActionButton>
          <TextInput
            accessibilityLabel="Motif du signalement"
            onChangeText={(value) => {
              setReportReasonById((current) => ({ ...current, [item.id]: value }));
            }}
            placeholder="Motif du signalement suspect"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={reportReasonById[item.id] ?? ""}
          />
          <ActionButton
            accessibilityHint="Signale ce bénéficiaire à Mansa Risk"
            onPress={() => {
              const reason = (reportReasonById[item.id] ?? "").trim();
              if (reason.length < 5) {
                setError("Décrivez le motif du signalement.");
                return;
              }
              void getWalletContext(session)
                .then((wallet) =>
                  reportClientBeneficiary(session, item.id, {
                    reason,
                    countryCode: wallet.countryCode,
                    environment: wallet.environment,
                    locale: "fr-FR",
                  }),
                )
                .then(load)
                .catch(() => {
                  setError("Signalement impossible.");
                });
            }}
            variant="secondary"
          >
            Signaler
          </ActionButton>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  status: { color: colors.focus, fontSize: typography.caption, fontWeight: "800" },
  card: { backgroundColor: colors.surfaceGlass, borderColor: colors.border, borderRadius: radius.lg, borderWidth: 1, gap: spacing.sm, padding: spacing.lg },
  input: { backgroundColor: colors.surface, borderColor: colors.border, borderRadius: radius.md, borderWidth: 1, color: colors.text, minHeight: 48, paddingHorizontal: spacing.md },
});
