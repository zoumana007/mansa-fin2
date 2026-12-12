import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import type { MansaPhoneContact } from "../api/profile";
import {
  createClientBeneficiary,
  getClientBeneficiaries,
  reportClientBeneficiary,
  updateClientBeneficiary,
} from "../api/transfers";
import type { ClientBeneficiary } from "../api/transfers";
import { findMansaPhoneContacts } from "../utils/mansa-phone-contacts";
import { getWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
type Props = ClientRuntime & { onSendToRecipient: (recipientHandle: string) => void };

export function BeneficiariesScreen(props: Props) {
  const { session } = props;
  return (
    <BeneficiaryList
      key={JSON.stringify([session?.apiBaseUrl, session?.payerWalletId])}
      {...props}
    />
  );
}

function BeneficiaryList({ session, connectionState, onSendToRecipient }: Props) {
  const [items, setItems] = useState<ClientBeneficiary[]>([]);
  const [handle, setHandle] = useState("");
  const [nicknameById, setNicknameById] = useState<Record<string, string>>({});
  const [reportReasonById, setReportReasonById] = useState<Record<string, string>>({});
  const [mansaContacts, setMansaContacts] = useState<MansaPhoneContact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const running = useRef(false);
  const revision = useRef(0);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const read = ++revision.current;
    setListState("loading");
    try {
      const next = await getClientBeneficiaries(session);
      if (!Array.isArray(next)) throw new Error("Liste invalide.");
      if (read !== revision.current) return;
      setItems(next);
      setListState("ready");
    } catch {
      if (read === revision.current) setListState("error");
    }
  }, [connectionState, session]);
  useEffect(() => {
    void load();
    return () => {
      revision.current++;
    };
  }, [load]);
  if (session === null || connectionState !== "online")
    return <ContentState state="empty" message="Les bénéficiaires nécessitent une connexion." />;
  const mutate = async (action: () => Promise<void>, failure: string) => {
    if (running.current || listState !== "ready") return;
    running.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch {
      setError(failure);
    } finally {
      running.current = false;
      setBusy(false);
    }
  };
  const update = (id: string, command: Parameters<typeof updateClientBeneficiary>[2]) =>
    mutate(async () => {
      const confirmed = await updateClientBeneficiary(session, id, command);
      setItems((current) =>
        current.map((item) =>
          item.id === confirmed.id
            ? {
                ...item,
                nickname: confirmed.nickname,
                status: confirmed.status,
                isFavorite: confirmed.isFavorite,
              }
            : item,
        ),
      );
      setNotice("Modification confirmée par Mansa.");
    }, "Modification non confirmée. Actualisez avant de réessayer.");
  const disabled = busy || listState !== "ready";
  return (
    <ScrollView contentContainerStyle={styles.container} indicatorStyle="white">
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>
          Bénéficiaires
        </Text>
        <Text style={styles.body}>
          Recherchez vos contacts déjà sur Mansa. Le répertoire n’est ni enregistré ni partagé avec
          un tiers.
        </Text>
      </View>
      <ActionButton
        accessibilityHint="Vérifie la liste de vos bénéficiaires avec Mansa"
        disabled={busy || listState === "loading"}
        onPress={() => void load()}
        variant="secondary"
      >
        {listState === "loading" ? "Actualisation…" : "Actualiser"}
      </ActionButton>
      {listState === "error" ? (
        <ContentState
          state="error"
          message="Impossible de vérifier les bénéficiaires. Actualisez pour réessayer."
        />
      ) : null}
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {notice}
        </Text>
      )}
      <ActionButton
        accessibilityHint="Demande l’autorisation puis recherche les contacts déjà sur Mansa"
        disabled={loadingContacts}
        onPress={() => {
          void (async () => {
            setLoadingContacts(true);
            setError(null);
            try {
              const contacts = await findMansaPhoneContacts(session);
              setMansaContacts(contacts);
              if (contacts.length === 0) setError("Aucun contact Mansa n’a été trouvé.");
            } catch (caught) {
              setError(
                caught instanceof Error ? caught.message : "Recherche des contacts impossible.",
              );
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
          <Text selectable style={styles.body}>
            {contact.phoneNumber}
          </Text>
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
      <TextInput
        accessibilityLabel="Identifiant Mansa du bénéficiaire"
        value={handle}
        onChangeText={setHandle}
        placeholder="Identifiant Mansa"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />
      <ActionButton
        accessibilityHint="Enregistre un bénéficiaire Mansa vérifié"
        disabled={disabled || handle.trim().length === 0}
        onPress={() => {
          void mutate(async () => {
            await createClientBeneficiary(session, {
              recipientHandle: handle.trim().replace(/^@/, "").toLowerCase(),
            });
            setHandle("");
            setNotice("Bénéficiaire enregistré par Mansa.");
            await load();
          }, "Ajout non confirmé.");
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
          <Text style={styles.body}>
            Moyen disponible : {item.availableTransferMethods.join(", ")}
          </Text>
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
            disabled={disabled}
            onPress={() => {
              const nickname = (nicknameById[item.id] ?? item.nickname ?? "").trim();
              if (nickname.length === 0) return;
              void update(item.id, { nickname });
            }}
            variant="secondary"
          >
            Enregistrer le surnom
          </ActionButton>
          <ActionButton
            accessibilityHint="Ajoute ou retire ce bénéficiaire des favoris"
            disabled={disabled}
            onPress={() => {
              void update(item.id, { isFavorite: !item.isFavorite });
            }}
          >
            {item.isFavorite ? "Retirer des favoris" : "Favori"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Masque ce bénéficiaire"
            disabled={disabled || item.status === "BLOCKED"}
            onPress={() => {
              void update(item.id, {
                status: item.status === "HIDDEN" ? "ACTIVE" : "HIDDEN",
              });
            }}
            variant="secondary"
          >
            {item.status === "HIDDEN" ? "Afficher" : "Masquer"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Bloque ce bénéficiaire"
            disabled={disabled || item.status === "BLOCKED"}
            onPress={() => {
              void update(item.id, { status: "BLOCKED" });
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
            disabled={disabled}
            onPress={() => {
              const reason = (reportReasonById[item.id] ?? "").trim();
              if (reason.length < 5) {
                setError("Décrivez le motif du signalement.");
                return;
              }
              void mutate(async () => {
                const wallet = await getWalletContext(session);
                const report = await reportClientBeneficiary(session, item.id, {
                  reason,
                  countryCode: wallet.countryCode,
                  environment: wallet.environment,
                  locale: "fr-FR",
                });
                setReportReasonById((current) => ({ ...current, [item.id]: "" }));
                setNotice(`Signalement confirmé · ${report.publicReference}`);
              }, "Signalement non confirmé.");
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

const f = visual.foundations;
const styles = StyleSheet.create({
  container: { backgroundColor: f.canvas, flexGrow: 1, gap: spacing.md, padding: spacing.md },
  intro: { gap: spacing.xs, paddingVertical: spacing.xs },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  sectionTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  status: { color: visual.spaces.transfers.accent, fontSize: typography.caption, fontWeight: "800" },
  card: {
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    paddingVertical: spacing.md,
  },
  input: {
    backgroundColor: f.surface,
    borderColor: f.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
});
