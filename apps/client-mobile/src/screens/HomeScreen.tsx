import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { formatMinorAmount, getWalletSnapshot } from "../api/wallet";
import { loadBalanceVisibility, saveBalanceVisibility } from "../api/wallet-preferences";
import type { WalletSnapshot } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { GlassActionButton, GlassPanel } from "@mansa/mobile-ui";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function HomeScreen({
  connectionState,
  onOpenHistory,
  onOpenActivity,
  onOpenNotifications,
  onOpenPayment,
  onOpenProfile,
  onOpenRequest,
  onOpenTransfer,
  session,
}: ClientRuntime & {
  onOpenNotifications: () => void;
  onOpenHistory: () => void;
  onOpenActivity: (entryId?: string) => void;
  onOpenPayment: () => void;
  onOpenRequest: () => void;
  onOpenTransfer: () => void;
  onOpenProfile: () => void;
}) {
  const [snapshot, setSnapshot] = useState<WalletSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);

  useEffect(() => {
    void loadBalanceVisibility()
      .then(setBalanceVisible)
      .catch(() => {
        setBalanceVisible(true);
      });
  }, []);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      setSnapshot(await getWalletSnapshot(session));
      setUpdatedAt(new Date().toISOString());
    } catch (caught) {
      setSnapshot(null);
      setError(caught instanceof Error ? caught.message : "Wallet impossible à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  const setVisibility = (visible: boolean) => {
    setBalanceVisible(visible);
    void saveBalanceVisibility(visible).catch(() => {
      setError("La préférence d’affichage n’a pas pu être enregistrée.");
    });
  };

  const amount = (value: string, currencyCode: string) =>
    balanceVisible ? formatMinorAmount(value, currencyCode) : "••••••";

  useEffect(() => {
    void load();
  }, [load]);

  if (session === null)
    return <ContentState message="Connectez-vous pour consulter votre wallet." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState
        message="Le solde n’est pas affiché hors ligne afin de ne pas présenter une valeur périmée."
        state="empty"
      />
    );
  if (loading && snapshot === null)
    return <ContentState message="Chargement du wallet confirmé par Mansa…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GlassPanel>
        <Text accessibilityRole="header" style={styles.title}>
          Bonjour
        </Text>
        <Text style={styles.subtitle}>Votre espace Mansa personnel et sécurisé.</Text>
      </GlassPanel>
      {snapshot === null ? null : (
        <View
          accessibilityLabel={
            balanceVisible
              ? `Solde disponible ${formatMinorAmount(snapshot.balance.availableBalance, snapshot.balance.currencyCode)}`
              : "Solde disponible masqué"
          }
          style={styles.card}
        >
          <Text style={styles.label}>Solde disponible</Text>
          <Text style={styles.balance}>
            {amount(snapshot.balance.availableBalance, snapshot.balance.currencyCode)}
          </Text>
          <Text style={styles.notice}>
            Solde comptable :{" "}
            {amount(snapshot.balance.accountingBalance, snapshot.balance.currencyCode)}
          </Text>
          {snapshot.balance.reservedBalance === "0" ? null : (
            <Text style={styles.notice}>
              Réservé : {amount(snapshot.balance.reservedBalance, snapshot.balance.currencyCode)}
            </Text>
          )}
        </View>
      )}
      <ActionButton
        accessibilityHint="Recharge le solde et l’activité depuis Mansa"
        onPress={() => {
          void load();
        }}
      >
        Actualiser
      </ActionButton>
      <ActionButton
        accessibilityHint="Ouvre l’historique complet du wallet"
        onPress={() => {
          onOpenHistory();
        }}
        variant="secondary"
      >
        Voir tout l’historique
      </ActionButton>
      <View style={styles.quickActions}>
        <GlassActionButton
          accessibilityHint="Ouvre le paiement QR Mansa"
          accessibilityLabel="Payer"
          onPress={() => {
            onOpenPayment();
          }}
          shape="pill"
        >
          Payer
        </GlassActionButton>
        <GlassActionButton
          accessibilityHint="Ouvre le transfert vers un utilisateur Mansa"
          accessibilityLabel="Envoyer"
          onPress={() => {
            onOpenTransfer();
          }}
          shape="pill"
        >
          Envoyer
        </GlassActionButton>
        <GlassActionButton
          accessibilityHint="Ouvre la demande d’argent adressée à un contact Mansa"
          accessibilityLabel="Demander"
          onPress={() => {
            onOpenRequest();
          }}
          shape="pill"
        >
          Demander
        </GlassActionButton>
      </View>
      <ActionButton
        accessibilityHint="Masque ou affiche les montants du wallet sur cet appareil"
        onPress={() => {
          setVisibility(!balanceVisible);
        }}
        variant="secondary"
      >
        {balanceVisible ? "Masquer les montants" : "Afficher les montants"}
      </ActionButton>
      {updatedAt === null ? null : (
        <Text style={styles.notice}>Mis à jour à {new Date(updatedAt).toLocaleTimeString()}.</Text>
      )}
      <ActionButton
        accessibilityHint="Ouvre le centre de notifications Mansa"
        onPress={onOpenNotifications}
        variant="secondary"
      >
        Voir mes notifications
      </ActionButton>
      <ActionButton
        accessibilityHint="Ouvre le profil et les réglages de sécurité"
        onPress={onOpenProfile}
        variant="secondary"
      >
        Profil et sécurité
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <Text accessibilityRole="header" style={styles.heading}>
        Activité récente
      </Text>
      <ActionButton
        accessibilityHint="Ouvre l’activité complète du wallet"
        onPress={onOpenActivity}
        variant="secondary"
      >
        Tout afficher
      </ActionButton>
      {snapshot === null && error !== null ? null : snapshot === null ||
        snapshot.history.length === 0 ? (
        <ContentState message="Aucune écriture comptabilisée pour ce wallet." state="empty" />
      ) : (
        snapshot.history.slice(0, 10).map((entry) => (
          <Pressable
            accessibilityHint="Ouvre l’activité complète pour consulter le détail"
            accessibilityRole="button"
            key={entry.id}
            onPress={() => {
              onOpenActivity(entry.id);
            }}
            style={styles.activity}
          >
            <View style={styles.activityText}>
              <Text numberOfLines={1} style={styles.activityTitle}>
                {entry.transaction.description || entry.label}
              </Text>
              <Text style={styles.notice}>
                {new Date(entry.transaction.effectiveAt).toLocaleString()}
              </Text>
            </View>
            <Text style={entry.direction === "CREDIT" ? styles.credit : styles.debit}>
              {entry.direction === "CREDIT" ? "+" : "−"}
              {amount(entry.amount, entry.currencyCode)}
            </Text>
          </Pressable>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.body, marginTop: spacing.xs },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  balance: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  notice: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  activity: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
    padding: spacing.md,
  },
  activityText: { flex: 1, gap: spacing.xs },
  quickActions: { flexDirection: "row", gap: spacing.md },
  activityTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  credit: { color: colors.focus, fontSize: typography.body, fontWeight: "800" },
  debit: { color: colors.danger, fontSize: typography.body, fontWeight: "800" },
});
