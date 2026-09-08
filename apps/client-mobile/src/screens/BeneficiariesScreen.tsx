import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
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
export function BeneficiariesScreen({ session, connectionState }: ClientRuntime) {
  const [items, setItems] = useState<ClientBeneficiary[]>([]);
  const [handle, setHandle] = useState("");
  const [nicknameById, setNicknameById] = useState<Record<string, string>>({});
  const [reportReasonById, setReportReasonById] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const load = async () => {
    if (session !== null) setItems(await getClientBeneficiaries(session));
  };
  useEffect(() => {
    void load().catch(() => {
      setError("Bénéficiaires indisponibles.");
    });
  }, []);
  if (session === null || connectionState !== "online")
    return <ContentState state="empty" message="Les bénéficiaires nécessitent une connexion." />;
  return (
    <ScrollView>
      <Text>Bénéficiaires</Text>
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
