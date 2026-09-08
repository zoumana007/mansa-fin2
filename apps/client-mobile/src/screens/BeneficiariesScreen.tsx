import { useEffect, useState } from "react";
import { ScrollView, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { createClientBeneficiary, getClientBeneficiaries } from "../api/transfers";
import type { ClientBeneficiary } from "../api/transfers";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
export function BeneficiariesScreen({ session, connectionState }: ClientRuntime) {
  const [items, setItems] = useState<ClientBeneficiary[]>([]);
  const [handle, setHandle] = useState("");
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
        </View>
      ))}
    </ScrollView>
  );
}
