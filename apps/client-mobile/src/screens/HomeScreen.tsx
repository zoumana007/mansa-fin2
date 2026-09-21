import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { formatMinorAmount, getWalletSnapshot } from "../api/wallet";
import { loadBalanceVisibility, saveBalanceVisibility } from "../api/wallet-preferences";
import type { WalletSnapshot } from "../api/wallet";
import { ContentState } from "../components/ContentState";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const homeTheme = clientSpaceThemes.home;

function HomeQuickAction({
  accessibilityHint,
  icon,
  label,
  onPress,
}: {
  accessibilityHint: string;
  icon: MansaIconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={label}
      containerStyle={styles.quickActionContainer}
      onPress={onPress}
      style={styles.quickAction}
    >
      <View style={styles.quickActionGlyph}>
        <MansaIcon color={homeTheme.accent} name={icon} size={22} />
      </View>
      <Text numberOfLines={1} style={styles.quickActionLabel}>
        {label}
      </Text>
    </MotionPressable>
  );
}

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
      <View style={styles.welcomePanel}>
        <Text accessibilityRole="header" style={styles.title}>
          Bonjour
        </Text>
        <Text style={styles.subtitle}>Votre argent, vos projets et vos services en un regard.</Text>
      </View>
      {snapshot === null ? null : (
        <View
          accessibilityLabel={
            balanceVisible
              ? `Solde disponible ${formatMinorAmount(snapshot.balance.availableBalance, snapshot.balance.currencyCode)}`
              : "Solde disponible masqué"
          }
          style={styles.balanceCard}
        >
          <View style={styles.balanceHeader}>
            <View style={styles.balanceCopy}>
              <Text style={styles.label}>Solde disponible</Text>
              <Text adjustsFontSizeToFit numberOfLines={1} style={styles.balance}>
                {amount(snapshot.balance.availableBalance, snapshot.balance.currencyCode)}
              </Text>
            </View>
            <GlassActionButton
              accentColor={homeTheme.accent}
              accessibilityHint="Masque ou affiche les montants du wallet sur cet appareil"
              accessibilityLabel={balanceVisible ? "Masquer les montants" : "Afficher les montants"}
              onPress={() => {
                setVisibility(!balanceVisible);
              }}
            >
              <MansaIcon color={homeTheme.accent} name={balanceVisible ? "eyeOff" : "eye"} />
            </GlassActionButton>
          </View>
          <View style={styles.balanceMeta}>
            <View style={styles.balanceMetric}>
              <Text style={styles.metricLabel}>Comptable</Text>
              <Text style={styles.metricValue}>
                {amount(snapshot.balance.accountingBalance, snapshot.balance.currencyCode)}
              </Text>
            </View>
            {snapshot.balance.reservedBalance === "0" ? null : (
              <View style={styles.balanceMetric}>
                <Text style={styles.metricLabel}>Réservé</Text>
                <Text style={styles.metricValue}>
                  {amount(snapshot.balance.reservedBalance, snapshot.balance.currencyCode)}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.balanceFooter}>
            <Text style={styles.notice}>
              {updatedAt === null
                ? `Wallet ${snapshot.balance.currencyCode}`
                : `Actualisé à ${new Date(updatedAt).toLocaleTimeString("fr-FR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}`}
            </Text>
            <GlassActionButton
              accessibilityHint="Recharge le solde et l’activité depuis Mansa"
              accessibilityLabel="Actualiser le wallet"
              accentColor={homeTheme.accent}
              disabled={loading}
              onPress={() => {
                void load();
              }}
            >
              <MansaIcon color={homeTheme.accent} name="refresh" />
            </GlassActionButton>
          </View>
        </View>
      )}
      <View style={styles.quickActions}>
        <HomeQuickAction
          accessibilityHint="Ouvre le paiement QR Mansa"
          icon="cards"
          label="Payer"
          onPress={onOpenPayment}
        />
        <HomeQuickAction
          accessibilityHint="Ouvre le transfert vers un utilisateur Mansa"
          icon="transfer"
          label="Envoyer"
          onPress={onOpenTransfer}
        />
        <HomeQuickAction
          accessibilityHint="Ouvre la demande d’argent adressée à un contact Mansa"
          icon="plus"
          label="Demander"
          onPress={onOpenRequest}
        />
        <HomeQuickAction
          accessibilityHint="Ouvre les cartes et l’historique du wallet"
          icon="finance"
          label="Wallet"
          onPress={onOpenHistory}
        />
      </View>
      {error === null ? null : <ContentState message={error} state="error" />}
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.heading}>
          Activité récente
        </Text>
        <Pressable
          accessibilityHint="Ouvre l’activité complète du wallet"
          accessibilityRole="button"
          onPress={() => {
            onOpenActivity();
          }}
        >
          <Text style={styles.sectionLink}>Tout afficher</Text>
        </Pressable>
      </View>
      {snapshot === null && error !== null ? null : snapshot === null ||
        snapshot.history.length === 0 ? (
        <ContentState message="Aucune écriture comptabilisée pour ce wallet." state="empty" />
      ) : (
        snapshot.history.slice(0, 10).map((entry) => (
          <GlassPanel key={entry.id}>
            <Pressable
              accessibilityHint="Ouvre l’activité complète pour consulter le détail"
              accessibilityRole="button"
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
          </GlassPanel>
        ))
      )}
      <View style={styles.secondaryActions}>
        <GlassActionButton
          accessibilityHint="Ouvre le centre de notifications Mansa"
          accessibilityLabel="Notifications"
          onPress={onOpenNotifications}
          shape="pill"
        >
          Notifications
        </GlassActionButton>
        <GlassActionButton
          accessibilityHint="Ouvre le profil et les réglages de sécurité"
          accessibilityLabel="Profil et sécurité"
          onPress={onOpenProfile}
          shape="pill"
        >
          Profil
        </GlassActionButton>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.md, paddingBottom: spacing.xxl },
  welcomePanel: { gap: spacing.xs, paddingTop: spacing.xs },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.body, marginTop: spacing.xs },
  balanceCard: {
    backgroundColor: colors.surfaceRaised,
    borderColor: "rgba(216, 180, 118, 0.42)",
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    padding: spacing.md,
    shadowColor: "#000000",
    shadowOffset: { height: 12, width: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 22,
  },
  balanceHeader: { alignItems: "flex-start", flexDirection: "row", gap: spacing.md },
  balanceCopy: { flex: 1, gap: spacing.xs },
  balanceMeta: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  balanceMetric: {
    backgroundColor: colors.surfaceGlass,
    borderRadius: radius.md,
    flexGrow: 1,
    gap: spacing.xs,
    minWidth: 130,
    padding: spacing.md,
  },
  balanceFooter: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  balance: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  notice: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  sectionHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  sectionLink: { color: homeTheme.accent, fontSize: typography.caption, fontWeight: "800" },
  activity: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
  },
  activityText: { flex: 1, gap: spacing.xs },
  quickActions: { flexDirection: "row", gap: spacing.xs, justifyContent: "space-between" },
  quickActionContainer: { flex: 1 },
  quickAction: { alignItems: "center", flex: 1, gap: spacing.xs },
  quickActionGlyph: {
    alignItems: "center",
    aspectRatio: 1,
    backgroundColor: homeTheme.glow,
    borderColor: "rgba(216, 180, 118, 0.42)",
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    maxWidth: 54,
    minHeight: 44,
    width: "100%",
  },
  quickActionLabel: { color: colors.text, fontSize: 12, fontWeight: "700" },
  secondaryActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  activityTitle: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  metricLabel: { color: colors.textMuted, fontSize: typography.caption },
  metricValue: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  credit: { color: colors.focus, fontSize: typography.body, fontWeight: "800" },
  debit: { color: colors.danger, fontSize: typography.body, fontWeight: "800" },
});
