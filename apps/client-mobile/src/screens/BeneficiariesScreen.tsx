import { useCallback, useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import * as Contacts from "expo-contacts";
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
    <ScrollView>
      <Text>Bénéficiaires</Text>
      <Text>
        Recherchez vos contacts déjà sur Mansa. Le répertoire n’est ni enregistré ni partagé avec
        un tiers.
      </Text>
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
        <View key={contact.mansaIdentifier}>
          <Text>
            {contact.firstName} {contact.lastNameMasked} · sur Mansa
          </Text>
          <Text>{contact.phoneNumber}</Text>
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
      <TextInput value={handle} onChangeText={setHandle} placeholder="Identifiant Mansa" />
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
        <View key={item.id}>
          <Text>
            {item.nickname ??
              item.recipient.profile?.firstName ??
              item.recipient.profile?.mansaIdentifier}
          </Text>
          <Text>{item.status}</Text>
          <Text>
            Dernier transfert :{" "}
            {item.lastTransferAt === null
              ? "aucun"
              : new Date(item.lastTransferAt).toLocaleDateString("fr-FR")}
          </Text>
          <Text>Moyen disponible : {item.availableTransferMethods.join(", ")}</Text>
          <TextInput
            accessibilityLabel="Surnom du bénéficiaire"
            onChangeText={(value) => {
              setNicknameById((current) => ({ ...current, [item.id]: value }));
            }}
            placeholder="Surnom facultatif"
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
