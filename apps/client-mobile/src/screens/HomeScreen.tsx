import { useCallback, useEffect, useRef, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import mansaPrimaryMark from "../../assets/mansa-primary-mark.png";
import type { ClientRuntime } from "../api/client-session";
import {
  formatMinorAmount,
  formatWalletAmount,
  getWalletSnapshot,
  type WalletSnapshot,
} from "../api/wallet";
import { loadBalanceVisibility, saveBalanceVisibility } from "../api/wallet-preferences";
import { ContentState } from "../components/ContentState";
import { HomeAppearanceBackdrop } from "../components/HomeAppearanceBackdrop";
import { HomeWidgetEditor } from "../components/HomeWidgetEditor";
import {
  HOME_WIDGETS,
  defaultHomeWidgets,
  type HomeWidget,
  type HomeWidgetId,
} from "../theme/home-widgets";
import {
  homeWidgetKey,
  loadHomeWidgets,
  saveHomeWidgets,
} from "../services/home-widget-preferences";
import type { HomeAppearance } from "../theme/home-appearance";
import { MansaIcon, type MansaIconName } from "../components/MansaIcon";
import { MotionPressable } from "@mansa/mobile-ui";
import { canonicalMansaClientVisualDirection } from "../theme/canonical-visual-direction";
import { radius, spacing, typography } from "../theme/tokens";
import { createDocumentRequestGate } from "../utils/document-request-gate";

const visual = canonicalMansaClientVisualDirection;
const foundation = visual.foundations;
const home = visual.spaces.home;

function HomeIconAction({
  accessibilityHint,
  accessibilityLabel,
  icon,
  onPress,
}: {
  accessibilityHint: string;
  accessibilityLabel: string;
  icon: MansaIconName;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={styles.iconAction}
    >
      <MansaIcon color={foundation.textPrimary} name={icon} size={19} />
    </MotionPressable>
  );
}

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
      onPress={onPress}
      style={styles.quickAction}
    >
      <View style={styles.quickActionGlyph}>
        <MansaIcon color={foundation.textPrimary} name={icon} size={20} />
      </View>
      <Text numberOfLines={1} style={styles.quickActionLabel}>
        {label}
      </Text>
    </MotionPressable>
  );
}

function HomeJourneyTile({
  caption,
  icon,
  label,
  onPress,
  wide,
}: {
  caption: string;
  icon: MansaIconName;
  label: string;
  onPress: () => void;
  wide: boolean;
}) {
  return (
    <MotionPressable
      accessibilityLabel={`Ouvrir ${label}`}
      onPress={onPress}
      containerStyle={[styles.journeyContainer, wide ? styles.journeyWide : null]}
      style={styles.journeyTile}
    >
      <View style={styles.journeyIcon}>
        <MansaIcon color={home.accent} name={icon} size={18} />
      </View>
      <Text numberOfLines={1} style={styles.journeyLabel}>
        {label}
      </Text>
      <Text numberOfLines={2} style={styles.journeyCaption}>
        {caption}
      </Text>
    </MotionPressable>
  );
}

type HomeProps = ClientRuntime & {
  appearance: HomeAppearance;
  onCustomize: () => void;
  onOpenCards: () => void;
  onOpenDocuments: () => void;
  onOpenFinance: (view: "Budgets" | "Coffres" | "Crédit & Projets") => void;
  onOpenMansaPlus: () => void;
  onOpenHistory: () => void;
  onOpenActivity: (entryId?: string) => void;
  onOpenPayment: () => void;
  onOpenRequest: () => void;
  onOpenTransfer: () => void;
  onOpenServices: () => void;
  onOpenProfile: () => void;
};

export function HomeScreen(props: HomeProps) {
  const { session, connectionState } = props;
  if (session === null)
    return <ContentState message="Connectez-vous pour consulter votre wallet." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState
        message="Le solde n’est pas affiché hors ligne afin de ne pas présenter une valeur périmée."
        state="empty"
      />
    );
  return (
    <HomeContent key={JSON.stringify([session.apiBaseUrl, session.payerWalletId])} {...props} />
  );
}

function HomeContent({
  appearance,
  onCustomize,
  connectionState,
  onOpenHistory,
  onOpenCards,
  onOpenDocuments,
  onOpenFinance,
  onOpenMansaPlus,
  onOpenActivity,
  onOpenPayment,
  onOpenProfile,
  onOpenRequest,
  onOpenTransfer,
  onOpenServices,
  session,
}: HomeProps) {
  const [snapshot, setSnapshot] = useState<WalletSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [visibilityError, setVisibilityError] = useState(false);
  const [requests] = useState(createDocumentRequestGate);
  const activeLoad = useRef<symbol | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [widgets, setWidgets] = useState(defaultHomeWidgets);
  const [layoutKey, setLayoutKey] = useState<string | null>(null);
  const [editingWidgets, setEditingWidgets] = useState(false);
  const apiBaseUrl = session?.apiBaseUrl;
  const payerWalletId = session?.payerWalletId;
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      requests.invalidate();
      activeLoad.current = null;
    };
  }, [requests]);
  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    void homeWidgetKey({ apiBaseUrl, payerWalletId })
      .then(async (key) => {
        const stored = await loadHomeWidgets(key).catch(defaultHomeWidgets);
        if (active) {
          setWidgets(stored);
          setLayoutKey(key);
        }
      })
      .catch(() => {
        /* Keep the initial layout when this device cannot derive the scope. */
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId]);

  const applyWidgets = async (next: HomeWidget[]) => {
    if (layoutKey === null) throw new Error("Disposition indisponible.");
    await saveHomeWidgets(layoutKey, next);
    if (!mounted.current) return;
    setWidgets(next);
    setEditingWidgets(false);
  };

  const openWidget: Record<HomeWidgetId, () => void> = {
    budgets: () => {
      onOpenFinance("Budgets");
    },
    vaults: () => {
      onOpenFinance("Coffres");
    },
    projects: () => {
      onOpenFinance("Crédit & Projets");
    },
    cards: onOpenCards,
    documents: onOpenDocuments,
    plus: onOpenMansaPlus,
    services: onOpenServices,
  };

  useEffect(() => {
    const current = requests.begin("visibility");
    void loadBalanceVisibility()
      .then((visible) => {
        if (current()) setBalanceVisible(visible);
      })
      .catch(() => {
        if (current()) setBalanceVisible(false);
      });
  }, [requests]);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online" || activeLoad.current !== null) return;
    const operation = Symbol();
    activeLoad.current = operation;
    const current = requests.begin("wallet");
    setLoading(true);
    setError(null);
    try {
      const verified = await getWalletSnapshot(session);
      if (!current()) return;
      setSnapshot(verified);
      setUpdatedAt(new Date().toISOString());
    } catch (caught) {
      if (current()) {
        setSnapshot(null);
        setUpdatedAt(null);
        setError(caught instanceof Error ? caught.message : "Wallet impossible à charger.");
      }
    } finally {
      if (activeLoad.current === operation) {
        activeLoad.current = null;
        if (current()) setLoading(false);
      }
    }
  }, [connectionState, requests, session]);

  const setVisibility = (visible: boolean) => {
    const current = requests.begin("visibility");
    setBalanceVisible(visible);
    setVisibilityError(false);
    void saveBalanceVisibility(visible).catch(() => {
      if (current()) setVisibilityError(true);
    });
  };

  const amount = (
    value: string,
    currencyCode: string,
    exact?: WalletSnapshot["balance"]["exactAccountingBalance"],
  ) => (balanceVisible ? formatWalletAmount(value, currencyCode, exact) : "••••••");

  useEffect(() => {
    void load();
    return () => {
      requests.invalidate("wallet");
      activeLoad.current = null;
    };
  }, [load, requests]);
  if (loading && snapshot === null)
    return <ContentState message="Chargement du wallet confirmé par Mansa…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
      <View style={styles.brandRow}>
        <Image
          accessibilityLabel="Logo Mansa"
          resizeMode="contain"
          source={mansaPrimaryMark}
          style={styles.brandMark}
        />
        <View style={styles.brandCopy}>
          <Text accessibilityRole="header" style={styles.title}>
            Bonjour
          </Text>
          <Text style={styles.subtitle}>Votre vue d’ensemble</Text>
        </View>
      </View>

      {snapshot === null ? null : (
        <View
          accessibilityLabel={
            balanceVisible
              ? `Solde disponible ${formatMinorAmount(snapshot.balance.availableBalance, snapshot.balance.currencyCode)}`
              : "Solde disponible masqué"
          }
          style={[styles.balanceSurface, appearance.kind === "photo" ? styles.photoBalance : null]}
        >
          <HomeAppearanceBackdrop appearance={appearance} />
          <View style={styles.balanceTopLine}>
            <Text style={styles.eyebrow}>SOLDE DISPONIBLE</Text>
            <HomeIconAction
              accessibilityHint="Masque ou affiche les montants du wallet sur cet appareil"
              accessibilityLabel={balanceVisible ? "Masquer les montants" : "Afficher les montants"}
              icon={balanceVisible ? "eyeOff" : "eye"}
              onPress={() => {
                setVisibility(!balanceVisible);
              }}
            />
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.balance}>
            {amount(snapshot.balance.availableBalance, snapshot.balance.currencyCode)}
          </Text>
          <View style={styles.balanceDivider} />
          <View style={styles.balanceDetails}>
            <View style={styles.balanceDetail}>
              <Text style={styles.detailLabel}>Comptable</Text>
              <Text style={styles.detailValue}>
                {amount(
                  snapshot.balance.accountingBalance,
                  snapshot.balance.currencyCode,
                  snapshot.balance.exactAccountingBalance,
                )}
              </Text>
            </View>
            {snapshot.balance.reservedBalance === "0" ? null : (
              <View style={styles.balanceDetail}>
                <Text style={styles.detailLabel}>Réservé</Text>
                <Text style={styles.detailValue}>
                  {amount(snapshot.balance.reservedBalance, snapshot.balance.currencyCode)}
                </Text>
              </View>
            )}
            <MotionPressable
              accessibilityHint="Recharge le solde et l’activité depuis Mansa"
              accessibilityLabel="Actualiser le wallet"
              disabled={loading}
              onPress={() => {
                void load();
              }}
              style={styles.refreshAction}
            >
              <MansaIcon color={home.accent} name="refresh" size={18} />
            </MotionPressable>
          </View>
          <Text style={styles.updatedAt}>
            {updatedAt === null
              ? `Wallet ${snapshot.balance.currencyCode}`
              : `Mis à jour à ${new Date(updatedAt).toLocaleTimeString("fr-FR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}`}
          </Text>
        </View>
      )}

      <MotionPressable
        accessibilityLabel="Personnaliser cet espace"
        onPress={onCustomize}
        style={styles.customize}
      >
        <Text style={styles.customizeText}>Personnaliser cet espace</Text>
      </MotionPressable>

      <View style={styles.quickActions}>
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
          accessibilityHint="Ouvre le paiement QR Mansa"
          icon="cards"
          label="Payer"
          onPress={onOpenPayment}
        />
        <HomeQuickAction
          accessibilityHint="Ouvre les cartes et l’historique du wallet"
          icon="finance"
          label="Wallet"
          onPress={onOpenHistory}
        />
      </View>

      {visibilityError ? (
        <ContentState
          message="La préférence d’affichage n’a pas pu être enregistrée."
          state="error"
        />
      ) : null}
      {error === null ? null : (
        <>
          <ContentState message={error} state="error" />
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Réessayer de charger le wallet"
            disabled={loading}
            onPress={() => void load()}
            style={styles.sectionLink}
          >
            <Text style={styles.sectionLinkText}>Réessayer</Text>
          </MotionPressable>
        </>
      )}

      <View style={styles.sectionHeader}>
        <View>
          <Text accessibilityRole="header" style={styles.heading}>
            Activité
          </Text>
          <Text style={styles.sectionCaption}>Vos dernières opérations confirmées</Text>
        </View>
        <MotionPressable
          accessibilityHint="Ouvre l’activité complète du wallet"
          accessibilityLabel="Tout afficher"
          onPress={() => {
            onOpenActivity();
          }}
          style={styles.sectionLink}
        >
          <Text style={styles.sectionLinkText}>Tout afficher</Text>
        </MotionPressable>
      </View>

      {snapshot === null && error !== null ? null : snapshot === null ||
        snapshot.history.length === 0 ? (
        <ContentState message="Aucune écriture comptabilisée pour ce wallet." state="empty" />
      ) : (
        <View style={styles.activityList}>
          {snapshot.history.slice(0, 6).map((entry, index) => (
            <MotionPressable
              accessibilityHint="Ouvre l’activité complète pour consulter le détail"
              accessibilityLabel={`Ouvrir ${entry.transaction.description || entry.label}`}
              key={entry.id}
              onPress={() => {
                onOpenActivity(entry.id);
              }}
              style={[styles.activity, index === 0 ? null : styles.activityWithDivider]}
            >
              <View
                style={[
                  styles.activityDirection,
                  entry.direction === "CREDIT" ? styles.creditDot : styles.debitDot,
                ]}
              >
                <MansaIcon
                  color={
                    entry.direction === "CREDIT" ? foundation.positive : foundation.textSecondary
                  }
                  name={entry.direction === "CREDIT" ? "activity" : "transfer"}
                  size={16}
                />
              </View>
              <View style={styles.activityText}>
                <Text numberOfLines={1} style={styles.activityTitle}>
                  {entry.transaction.description || entry.label}
                </Text>
                <Text style={styles.activityDate}>
                  {new Date(entry.transaction.effectiveAt).toLocaleString("fr-FR", {
                    day: "2-digit",
                    month: "short",
                  })}
                </Text>
              </View>
              <Text
                accessibilityLabel={balanceVisible ? undefined : "Montant masqué"}
                style={
                  !balanceVisible
                    ? styles.activityDate
                    : entry.direction === "CREDIT"
                      ? styles.credit
                      : styles.debit
                }
              >
                {balanceVisible ? (entry.direction === "CREDIT" ? "+" : "−") : ""}
                {amount(entry.amount, entry.currencyCode, entry.exactAmount)}
              </Text>
            </MotionPressable>
          ))}
        </View>
      )}

      <View style={styles.sectionHeader}>
        <View>
          <Text accessibilityRole="header" style={styles.heading}>
            Votre écosystème
          </Text>
          <Text style={styles.sectionCaption}>Pilotez chaque partie de votre quotidien Mansa</Text>
        </View>
      </View>
      <MotionPressable
        accessibilityLabel="Organiser les widgets"
        disabled={layoutKey === null}
        onPress={() => {
          setEditingWidgets(true);
        }}
        style={styles.customize}
      >
        <Text style={styles.customizeText}>Organiser les widgets</Text>
      </MotionPressable>
      {widgets.some(({ visible }) => visible) ? null : (
        <ContentState
          message="Tous vos widgets sont masqués. Vous pouvez en afficher à nouveau depuis Organiser les widgets."
          state="empty"
        />
      )}
      <View style={styles.journeyGrid}>
        {widgets
          .filter(({ visible }) => visible)
          .map((widget) => {
            const definition = HOME_WIDGETS.find(({ id }) => id === widget.id);
            return definition === undefined ? null : (
              <HomeJourneyTile
                key={widget.id}
                caption={definition.caption}
                icon={definition.icon}
                label={definition.label}
                onPress={openWidget[widget.id]}
                wide={widget.size === "wide"}
              />
            );
          })}
      </View>
      {editingWidgets ? (
        <HomeWidgetEditor
          initial={widgets}
          onApply={applyWidgets}
          onClose={() => {
            setEditingWidgets(false);
          }}
        />
      ) : null}

      <View style={styles.utilityRow}>
        <MotionPressable
          accessibilityHint="Ouvre le profil et les réglages de sécurité"
          accessibilityLabel="Profil et sécurité"
          onPress={onOpenProfile}
          style={styles.utilityAction}
        >
          <MansaIcon color={foundation.textSecondary} name="profile" size={17} />
          <Text style={styles.utilityActionLabel}>Profil et sécurité</Text>
        </MotionPressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: foundation.canvas,
    flexGrow: 1,
    gap: spacing.lg,
    padding: spacing.md,
    paddingBottom: spacing.xxl,
  },
  brandRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm, minHeight: 56 },
  brandMark: { height: 48, width: 48 },
  brandCopy: { flex: 1, gap: 1 },
  title: { color: foundation.textPrimary, fontSize: 23, fontWeight: "700", letterSpacing: -0.5 },
  subtitle: { color: foundation.textSecondary, fontSize: 13, fontWeight: "500" },
  iconAction: {
    alignItems: "center",
    backgroundColor: foundation.raisedSurface,
    borderColor: foundation.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 40,
    justifyContent: "center",
    width: 40,
  },
  balanceSurface: {
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.md,
    overflow: "hidden",
    padding: spacing.md,
  },
  photoBalance: { justifyContent: "flex-end", minHeight: 235 },
  customize: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  customizeText: { color: home.accent, fontSize: 13, fontWeight: "700" },
  balanceTopLine: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  eyebrow: {
    color: foundation.textSecondary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.15,
  },
  balance: { color: foundation.textPrimary, fontSize: 32, fontWeight: "700", letterSpacing: -1.2 },
  balanceDivider: { backgroundColor: foundation.border, height: StyleSheet.hairlineWidth },
  balanceDetails: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  balanceDetail: { flex: 1, gap: 3 },
  detailLabel: { color: foundation.textSecondary, fontSize: 12, fontWeight: "600" },
  detailValue: { color: foundation.textSecondary, fontSize: 13, fontWeight: "700" },
  refreshAction: {
    alignItems: "center",
    borderColor: "rgba(207, 164, 87, 0.28)",
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 36,
    justifyContent: "center",
    width: 36,
  },
  updatedAt: { color: foundation.textSecondary, fontSize: 11, fontWeight: "500" },
  quickActions: { flexDirection: "row", gap: spacing.sm, justifyContent: "space-between" },
  quickAction: { alignItems: "center", flex: 1, gap: spacing.sm },
  quickActionGlyph: {
    alignItems: "center",
    backgroundColor: foundation.raisedSurface,
    borderColor: foundation.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  quickActionLabel: { color: foundation.textSecondary, fontSize: 12, fontWeight: "700" },
  sectionHeader: { alignItems: "flex-end", flexDirection: "row", justifyContent: "space-between" },
  heading: {
    color: foundation.textPrimary,
    fontSize: typography.heading,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  sectionCaption: { color: foundation.textTertiary, fontSize: 12, marginTop: 2 },
  sectionLink: { paddingBottom: 2, paddingLeft: spacing.sm, paddingTop: spacing.sm },
  sectionLinkText: { color: home.accent, fontSize: 13, fontWeight: "800" },
  activityList: {
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    overflow: "hidden",
  },
  activity: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 66,
    padding: spacing.md,
  },
  activityWithDivider: { borderColor: foundation.border, borderTopWidth: StyleSheet.hairlineWidth },
  activityDirection: {
    alignItems: "center",
    borderRadius: radius.pill,
    height: 34,
    justifyContent: "center",
    width: 34,
  },
  creditDot: { backgroundColor: "rgba(66, 197, 152, 0.10)" },
  debitDot: { backgroundColor: "rgba(255, 255, 255, 0.06)" },
  activityText: { flex: 1, gap: 3 },
  activityTitle: { color: foundation.textPrimary, fontSize: 14, fontWeight: "700" },
  activityDate: { color: foundation.textTertiary, fontSize: 12, fontWeight: "500" },
  credit: { color: foundation.positive, fontSize: 13, fontWeight: "800" },
  debit: { color: foundation.textPrimary, fontSize: 13, fontWeight: "800" },
  utilityRow: { flexDirection: "row", gap: spacing.sm },
  utilityAction: {
    alignItems: "center",
    borderColor: foundation.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: spacing.sm,
  },
  utilityActionLabel: { color: foundation.textSecondary, fontSize: 12, fontWeight: "700" },
  journeyGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  journeyContainer: { width: "48%" },
  journeyWide: { width: "100%" },
  journeyTile: {
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 4,
    minHeight: 112,
    padding: spacing.sm,
  },
  journeyIcon: {
    alignItems: "center",
    backgroundColor: "rgba(207, 164, 87, 0.10)",
    borderRadius: radius.pill,
    height: 32,
    justifyContent: "center",
    marginBottom: 2,
    width: 32,
  },
  journeyLabel: { color: foundation.textPrimary, fontSize: 13, fontWeight: "700" },
  journeyCaption: { color: foundation.textSecondary, fontSize: 11, lineHeight: 15 },
});
