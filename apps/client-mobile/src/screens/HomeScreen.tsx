import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";
import { SafeAreaView } from "react-native-safe-area-context";
import { ClientModal } from "../components/ClientModal";
import { getClientProfileOverview, type ClientKycStatus } from "../api/profile";
import { getClientBudgetUsage, listClientBudgets } from "../api/budgets";
import { listClientSavingsVaults } from "../api/savings";
import { listClientProjects } from "../api/projects";
import type { ClientRuntime } from "../api/client-session";
import { formatWalletAmount, getWalletSnapshot, type WalletSnapshot } from "../api/wallet";
import { loadBalanceVisibility, saveBalanceVisibility } from "../api/wallet-preferences";
import { ContentState } from "../components/ContentState";
import { HomeAppearanceBackdrop } from "../components/HomeAppearanceBackdrop";
import { HomeWidgetEditor } from "../components/HomeWidgetEditor";
import { HomeCardsRail } from "../components/HomeCardsRail";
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
  primary = false,
}: {
  accessibilityHint: string;
  icon: MansaIconName;
  label: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <MotionPressable
      accessibilityHint={accessibilityHint}
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.quickAction}
    >
      <View style={[styles.quickActionGlyph, primary ? styles.quickActionPrimary : null]}>
        <MansaIcon
          color={primary ? foundation.canvas : foundation.textPrimary}
          name={icon}
          size={20}
        />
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
  progress,
  tone,
}: {
  caption: string;
  icon: MansaIconName;
  label: string;
  onPress: () => void;
  wide: boolean;
  progress?: number | undefined;
  tone?: string | undefined;
}) {
  return (
    <MotionPressable
      accessibilityLabel={`Ouvrir ${label}`}
      onPress={onPress}
      containerStyle={[styles.journeyContainer, wide ? styles.journeyWide : null]}
      style={styles.journeyTile}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="widgetGlass" x1="0%" y1="0%" x2="95%" y2="100%">
              <Stop offset="0" stopColor="#252930" />
              <Stop offset="1" stopColor="#17191E" />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#widgetGlass)" />
        </Svg>
      </View>
      <View style={styles.journeyIcon}>
        <MansaIcon color={foundation.textPrimary} name={icon} size={22} />
      </View>
      <View style={styles.journeyCopy}>
        <Text numberOfLines={2} style={styles.journeyLabel}>
          {label}
        </Text>
        <Text numberOfLines={wide ? 2 : 1} style={styles.journeyCaption}>
          {caption}
        </Text>
      </View>
      {progress === undefined ? null : (
        <View
          style={styles.widgetProgress}
          accessibilityLabel={`Progression : ${progress} pour cent`}
        >
          <View style={styles.widgetTrack}>
            <View
              style={[
                styles.widgetFill,
                { width: `${Math.min(100, progress)}%`, backgroundColor: tone ?? home.accent },
              ]}
            />
          </View>
          <Text style={styles.journeyCaption}>{progress} %</Text>
        </View>
      )}
    </MotionPressable>
  );
}

type HomeProps = ClientRuntime & {
  appearance: HomeAppearance;
  onCustomize: () => void;
  onOpenCards: () => void;
  onOpenCard: (cardId: string) => void;
  onOpenDocuments: () => void;
  onOpenFinance: (view: "Budgets" | "Coffres" | "Crédit & Projets") => void;
  onOpenMansaPlus: () => void;
  onOpenMarketplace: () => void;
  onOpenHistory: () => void;
  onOpenActivity: (entryId?: string) => void;
  onOpenPayment: () => void;
  onOpenRequest: () => void;
  onOpenTransfer: () => void;
  onOpenServices: () => void;
  onOpenFunding: () => void;
  onOpenScheduled: () => void;
  onOpenIdentity: (status: ClientKycStatus) => void;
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
  onOpenCard,
  onOpenDocuments,
  onOpenFinance,
  onOpenMansaPlus,
  onOpenMarketplace,
  onOpenActivity,
  onOpenPayment,
  onOpenRequest,
  onOpenTransfer,
  onOpenServices,
  onOpenFunding,
  onOpenScheduled,
  onOpenIdentity,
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
  const [moreOpen, setMoreOpen] = useState(false);
  const [fundingOpen, setFundingOpen] = useState(false);
  const [kyc, setKyc] = useState<ClientKycStatus | null>(null);
  const [widgetProgress, setWidgetProgress] = useState<Partial<Record<HomeWidgetId, number>>>({});
  const [widgetCounts, setWidgetCounts] = useState<Partial<Record<HomeWidgetId, number>>>({});
  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    let active = true;
    void getClientProfileOverview(session)
      .then((value) => {
        if (active) setKyc(value.kyc);
      })
      .catch(() => undefined);
    if (balanceVisible) {
      void Promise.allSettled([
        Promise.all([getClientBudgetUsage(session), listClientBudgets(session)]),
        listClientSavingsVaults(session),
        listClientProjects(session),
      ] as const)
        .then(([budget, vault, projects]) => {
          if (!active) return;
          const currency = snapshot?.balance.currencyCode;
          if (!currency) return;
          const budgetIds = new Set(
            budget.status === "fulfilled"
              ? budget.value[1]
                  .filter(
                    (row) =>
                      row.currencyCode === currency &&
                      row.status === "ACTIVE" &&
                      row.scope === "CATEGORY",
                  )
                  .map((row) => row.id)
              : [],
          );
          const budgetRows =
            budget.status === "fulfilled"
              ? budget.value[0].filter((row) => budgetIds.has(row.budgetId))
              : [];
          const vaultRows =
            vault.status === "fulfilled"
              ? vault.value.filter(
                  (row) =>
                    row.wallet.currencyCode === currency &&
                    row.status !== "ARCHIVED" &&
                    row.targetAmount !== null,
                )
              : [];
          const rate = (used: bigint, target: bigint) =>
            target <= 0n
              ? undefined
              : Number(
                  (used * 100n) / target > 999n
                    ? 999n
                    : (used * 100n) / target < 0n
                      ? 0n
                      : (used * 100n) / target,
                );
          const budgetRate = rate(
            budgetRows.reduce((total, row) => total + BigInt(row.spentAmount), 0n),
            budgetRows.reduce((total, row) => total + BigInt(row.limitAmount), 0n),
          );
          const vaultRate = rate(
            vaultRows.reduce((total, row) => total + BigInt(row.balance), 0n),
            vaultRows.reduce((total, row) => total + BigInt(row.targetAmount ?? "0"), 0n),
          );
          const projectRows =
            projects.status === "fulfilled" && Array.isArray(projects.value)
              ? projects.value.filter(
                  (row) =>
                    row?.currencyCode === currency &&
                    ["ACTIVE", "PAUSED", "COMPLETED"].includes(row.status) &&
                    /^\d{1,39}$/.test(row.currentAmount) &&
                    /^[1-9]\d{0,38}$/.test(row.targetAmount),
                )
              : [];
          const projectRate = rate(
            projectRows.reduce((total, row) => total + BigInt(row.currentAmount), 0n),
            projectRows.reduce((total, row) => total + BigInt(row.targetAmount), 0n),
          );
          setWidgetProgress({
            ...(budgetRate === undefined ? {} : { budgets: budgetRate }),
            ...(vaultRate === undefined ? {} : { vaults: vaultRate }),
            ...(projectRate === undefined ? {} : { projects: projectRate }),
          });
          setWidgetCounts({
            ...(budget.status === "fulfilled" ? { budgets: budgetIds.size } : {}),
            ...(vault.status === "fulfilled" ? { vaults: vaultRows.length } : {}),
            ...(projects.status === "fulfilled" ? { projects: projectRows.length } : {}),
          });
        })
        .catch(() => {
          if (active) {
            setWidgetProgress({});
            setWidgetCounts({});
          }
        });
    } else setWidgetProgress({});
    return () => {
      active = false;
    };
  }, [session, connectionState, balanceVisible, snapshot?.balance.currencyCode]);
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
    <ScrollView contentContainerStyle={styles.container} indicatorStyle="white">
      <View style={styles.homeHero}>
        <HomeAppearanceBackdrop appearance={appearance} />
        {appearance.kind === "obsidian" ? <HomeRibbon /> : null}
        <View style={styles.heroTools}>
          <HomeIconAction
            accessibilityLabel={balanceVisible ? "Masquer les montants" : "Afficher les montants"}
            accessibilityHint="Change la visibilité des montants sur cet appareil"
            icon={balanceVisible ? "eyeOff" : "eye"}
            onPress={() => setVisibility(!balanceVisible)}
          />
        </View>
        <View style={styles.heroBalance}>
          <Text style={styles.accountLabel}>
            Personnel{snapshot === null ? "" : ` · ${snapshot.balance.currencyCode}`}
          </Text>
          <Text
            accessibilityLabel={balanceVisible ? undefined : "Solde disponible masqué"}
            adjustsFontSizeToFit
            minimumFontScale={0.45}
            numberOfLines={1}
            style={styles.balance}
          >
            {snapshot === null
              ? "—"
              : amount(snapshot.balance.availableBalance, snapshot.balance.currencyCode)}
          </Text>
          <MotionPressable
            accessibilityRole="button"
            onPress={onOpenHistory}
            style={styles.accountPill}
          >
            <MansaIcon name="finance" color={foundation.textPrimary} size={19} />
            <Text style={styles.accountPillText}>Comptes</Text>
            <MansaIcon name="chevronRight" color={foundation.textPrimary} size={15} />
          </MotionPressable>
        </View>
        <View style={styles.quickActions}>
          <HomeQuickAction
            accessibilityHint="Ouvre le virement Mansa"
            icon="send"
            label="Transférer"
            onPress={onOpenTransfer}
          />
          <HomeQuickAction
            accessibilityHint="Ouvre les options de dépôt disponibles"
            icon="plus"
            label="Ajouter"
            onPress={() => setFundingOpen(true)}
          />
          <HomeQuickAction
            accessibilityHint="Ouvre le paiement QR Mansa"
            icon="qr"
            label="Payer"
            onPress={onOpenPayment}
          />
          <HomeQuickAction
            accessibilityHint="Affiche les autres actions de l’accueil"
            icon="more"
            label="Plus"
            onPress={() => setMoreOpen(true)}
          />
        </View>
      </View>
      {kyc &&
      ["NOT_STARTED", "REJECTED", "EXPIRED", "ADDITIONAL_INFORMATION_REQUIRED"].includes(
        kyc.status,
      ) ? (
        <MotionPressable
          accessibilityRole="button"
          onPress={() => onOpenIdentity(kyc)}
          style={styles.identityNotice}
        >
          <MansaIcon name="shield" color={home.accent} size={24} />
          <View style={styles.activityText}>
            <Text style={styles.activityTitle}>Mettez à jour vos informations</Text>
            <Text style={styles.activityDate}>Consultez la vérification de votre identité.</Text>
          </View>
          <MansaIcon name="chevronRight" color={foundation.textPrimary} size={17} />
        </MotionPressable>
      ) : null}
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
        <View style={styles.activityHeading}>
          <Text accessibilityRole="header" style={styles.heading}>
            Activité récente
          </Text>
        </View>
        <MotionPressable
          accessibilityRole="button"
          accessibilityHint="Ouvre l’activité complète du wallet"
          accessibilityLabel="Afficher toute l’activité"
          onPress={() => {
            onOpenActivity();
          }}
          style={styles.sectionLink}
        >
          <Text style={styles.sectionLinkText}>Tout afficher</Text>
        </MotionPressable>
      </View>

      {snapshot === null ? (
        <Text style={styles.emptyActivity}>L’activité n’a pas pu être chargée.</Text>
      ) : snapshot.history.length === 0 ? (
        <Text style={styles.emptyActivity}>Aucune opération pour le moment.</Text>
      ) : (
        <View style={styles.activityList}>
          {snapshot.history.slice(0, 3).map((entry, index) => (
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
                  {entry.operation?.kind === "TRANSFER"
                    ? entry.direction === "CREDIT"
                      ? "Virement reçu"
                      : "Virement envoyé"
                    : entry.operation?.kind === "PAYMENT"
                      ? "Paiement"
                      : "Opération"}
                </Text>
              </View>
              <View style={styles.activityAmountColumn}>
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
                <Text style={styles.activityDate}>
                  {homeActivityDate(entry.transaction.effectiveAt)}
                </Text>
              </View>
            </MotionPressable>
          ))}
        </View>
      )}

      <MotionPressable
        accessibilityRole="button"
        onPress={onOpenMansaPlus}
        style={styles.plusBanner}
      >
        <HomeRibbon />
        <View style={styles.bannerCopy}>
          <Text style={styles.bannerKicker}>MANSA+</Text>
          <Text style={styles.bannerTitle}>Plus de liberté avec Mansa+</Text>
          <Text style={styles.bannerCaption}>Explorez vos avantages et services.</Text>
          <View style={styles.bannerPill}>
            <Text style={styles.bannerPillText}>Découvrir</Text>
          </View>
        </View>
        <View pointerEvents="none" style={styles.bannerCard}>
          <MansaIcon name="sparkle" color={home.accent} size={23} />
          <Text style={styles.bannerKicker}>MANSA+</Text>
        </View>
      </MotionPressable>
      <MotionPressable
        accessibilityRole="button"
        onPress={onOpenMarketplace}
        style={styles.identityNotice}
      >
        <MansaIcon name="services" color={home.accent} size={22} />
        <View style={styles.activityText}>
          <Text style={styles.activityTitle}>Marché des partenaires</Text>
          <Text style={styles.activityDate}>Offres publiées dans Mansa+</Text>
        </View>
        <MansaIcon name="chevronRight" color={foundation.textSecondary} size={17} />
      </MotionPressable>
      <View style={styles.sectionHeader}>
        <Text accessibilityRole="header" style={styles.heading}>
          Widgets
        </Text>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Organiser les widgets"
          disabled={layoutKey === null}
          onPress={() => {
            setEditingWidgets(true);
          }}
          style={styles.sectionLink}
        >
          <Text style={styles.sectionLinkText}>Ajouter +</Text>
        </MotionPressable>
      </View>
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
                caption={widgetCaption(widget.id, definition.caption, widgetCounts[widget.id])}
                icon={
                  widget.id === "vaults"
                    ? "savings"
                    : widget.id === "projects"
                      ? "target"
                      : definition.icon
                }
                label={
                  widget.id === "vaults"
                    ? "Épargne"
                    : widget.id === "projects"
                      ? "Objectifs"
                      : definition.label
                }
                onPress={openWidget[widget.id]}
                wide={widget.size === "wide"}
                progress={balanceVisible ? widgetProgress[widget.id] : undefined}
                tone={
                  widget.id === "budgets"
                    ? "#9257ED"
                    : widget.id === "vaults"
                      ? "#28B8ED"
                      : "#19C777"
                }
              />
            );
          })}
      </View>
      <HomeCardsRail
        session={session}
        connectionState={connectionState}
        onOpenCards={onOpenCards}
        onOpenCard={onOpenCard}
      />
      {moreOpen ? (
        <ClientModal
          visible
          presentationStyle="fullScreen"
          onRequestClose={() => setMoreOpen(false)}
        >
          <SafeAreaView style={styles.moreScreen}>
            <View style={styles.moreClose}>
              <HomeIconAction
                accessibilityLabel="Fermer Plus"
                accessibilityHint="Revient à l’accueil"
                icon="close"
                onPress={() => setMoreOpen(false)}
              />
            </View>
            <ScrollView contentContainerStyle={styles.moreContent}>
              <Text accessibilityRole="header" style={styles.moreTitle}>
                Que souhaitez-vous faire ?
              </Text>
              <HomeActionGroup
                close={() => setMoreOpen(false)}
                actions={[
                  [
                    "Transférer de l’argent",
                    "Envoyer depuis votre compte Mansa",
                    "send",
                    onOpenTransfer,
                  ],
                  [
                    "Ajouter de l’argent",
                    "Consulter les options de dépôt",
                    "plus",
                    () => setFundingOpen(true),
                  ],
                  ["Payer", "Scanner un QR Mansa", "qr", onOpenPayment],
                  [
                    "Demander de l’argent",
                    "Envoyer une demande à un contact",
                    "profile",
                    onOpenRequest,
                  ],
                ]}
              />
              <HomeActionGroup
                close={() => setMoreOpen(false)}
                actions={[
                  [
                    "Comptes et opérations",
                    "Consulter votre portefeuille et son historique",
                    "finance",
                    onOpenHistory,
                  ],
                  [
                    "Virement programmé",
                    "Consulter ou planifier un virement",
                    "calendar",
                    onOpenScheduled,
                  ],
                  [
                    "Relevés et documents",
                    "Consulter vos documents financiers",
                    "ticket",
                    onOpenDocuments,
                  ],
                  [
                    "Personnaliser l’accueil",
                    "Modifier le fond de votre espace",
                    "sparkle",
                    onCustomize,
                  ],
                  [
                    "Organiser les widgets",
                    "Choisir vos raccourcis",
                    "filter",
                    () => {
                      if (layoutKey !== null) setEditingWidgets(true);
                    },
                  ],
                ]}
              />
              {snapshot !== null ? (
                <View style={styles.actionGroup}>
                  <Text style={styles.accountPillText}>Détail du solde</Text>
                  <Text style={styles.activityDate}>
                    Comptable ·{" "}
                    {amount(
                      snapshot.balance.accountingBalance,
                      snapshot.balance.currencyCode,
                      snapshot.balance.exactAccountingBalance,
                    )}
                  </Text>
                  <Text style={styles.activityDate}>
                    Réservé ·{" "}
                    {amount(snapshot.balance.reservedBalance, snapshot.balance.currencyCode)}
                  </Text>
                  {updatedAt ? (
                    <Text style={styles.activityDate}>
                      Actualisé à{" "}
                      {new Date(updatedAt).toLocaleTimeString("fr-FR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </Text>
                  ) : null}
                  <MotionPressable
                    accessibilityRole="button"
                    disabled={loading}
                    onPress={() => void load()}
                    style={styles.sectionLink}
                  >
                    <Text style={styles.sectionLinkText}>Actualiser le wallet</Text>
                  </MotionPressable>
                </View>
              ) : null}
            </ScrollView>
          </SafeAreaView>
        </ClientModal>
      ) : null}
      {fundingOpen ? (
        <ClientModal
          visible
          presentationStyle="fullScreen"
          onRequestClose={() => setFundingOpen(false)}
        >
          <SafeAreaView style={styles.moreScreen}>
            <View style={styles.moreClose}>
              <HomeIconAction
                accessibilityLabel="Fermer Ajouter de l’argent"
                accessibilityHint="Revient à l’accueil"
                icon="close"
                onPress={() => setFundingOpen(false)}
              />
            </View>
            <ScrollView contentContainerStyle={styles.moreContent}>
              <Text accessibilityRole="header" style={styles.moreTitle}>
                Ajouter de l’argent
              </Text>
              <Text style={styles.accountLabel}>
                Compte personnel{snapshot ? ` · ${snapshot.balance.currencyCode}` : ""}
              </Text>
              <Text style={styles.activityDate}>Choisissez comment alimenter votre compte.</Text>
              <HomeActionGroup
                close={() => setFundingOpen(false)}
                actions={[
                  [
                    "Dépôt en espèces",
                    "Voir les agents Mansa et les conditions du dépôt",
                    "finance",
                    onOpenFunding,
                  ],
                  [
                    "Recevoir d’un contact Mansa",
                    "Envoyer une demande de paiement",
                    "profile",
                    onOpenRequest,
                  ],
                ]}
              />
            </ScrollView>
          </SafeAreaView>
        </ClientModal>
      ) : null}
      {editingWidgets ? (
        <HomeWidgetEditor
          initial={widgets}
          onApply={applyWidgets}
          onClose={() => {
            setEditingWidgets(false);
          }}
        />
      ) : null}
    </ScrollView>
  );
}

function widgetCaption(id: HomeWidgetId, fallback: string, count: number | undefined) {
  if (count === undefined) return fallback;
  const noun =
    id === "budgets"
      ? "catégorie"
      : id === "vaults"
        ? "objectif"
        : id === "projects"
          ? "projet"
          : null;
  return noun === null ? fallback : `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function homeActivityDate(value: string) {
  const date = new Date(value);
  return date.toDateString() === new Date().toDateString()
    ? `Aujourd’hui, ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
    : date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function HomeActionGroup({
  actions,
  close,
}: {
  actions: readonly (readonly [string, string, MansaIconName, () => void])[];
  close: () => void;
}) {
  return (
    <View style={styles.actionGroup}>
      {actions.map(([label, detail, icon, open], index) => (
        <MotionPressable
          key={label}
          accessibilityRole="button"
          onPress={() => {
            close();
            open();
          }}
          style={[styles.menuRow, index > 0 && styles.activityWithDivider]}
        >
          <View style={styles.quickActionGlyph}>
            <MansaIcon name={icon} color={foundation.textPrimary} size={21} />
          </View>
          <View style={styles.activityText}>
            <Text style={styles.activityTitle}>{label}</Text>
            <Text style={styles.activityDate}>{detail}</Text>
          </View>
          <MansaIcon name="chevronRight" color={foundation.textSecondary} size={17} />
        </MotionPressable>
      ))}
    </View>
  );
}

function HomeRibbon() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 240" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="homeRibbon" x1="0%" y1="100%" x2="95%" y2="0%">
            <Stop offset="0" stopColor="#0B1017" stopOpacity="0" />
            <Stop offset="0.62" stopColor="#586E84" stopOpacity="0.42" />
            <Stop offset="1" stopColor="#EBC477" stopOpacity="0.86" />
          </LinearGradient>
        </Defs>
        <Path
          d="M-20 177C111 115 131 103 224 154C291 190 309 38 423 17L423 103C334 105 316 200 227 168C127 131 99 140-20 211Z"
          fill="url(#homeRibbon)"
          opacity={0.64}
        />
        <Path
          d="M-20 177C111 115 131 103 224 154C291 190 309 38 423 17"
          stroke="url(#homeRibbon)"
          strokeWidth={1.4}
          fill="none"
        />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  homeHero: {
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: 232,
    overflow: "hidden",
  },
  heroTools: { position: "absolute", right: spacing.md, top: 0, zIndex: 1 },
  heroBalance: {
    alignItems: "center",
    gap: spacing.sm,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
  },
  accountLabel: { color: foundation.textSecondary, fontSize: 15 },
  accountPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    minHeight: 42,
    borderRadius: radius.pill,
    backgroundColor: foundation.raisedSurface,
  },
  accountPillText: { color: foundation.textPrimary, fontSize: 14, fontWeight: "700" },
  identityNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: foundation.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: foundation.border,
  },
  plusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: "#171717",
    borderRadius: radius.lg,
    overflow: "hidden",
    padding: spacing.md,
  },
  bannerCard: {
    width: 104,
    height: 66,
    justifyContent: "space-between",
    padding: 8,
    backgroundColor: "#111216",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: home.accent,
    transform: [{ rotate: "-9deg" }],
  },
  bannerPill: {
    alignSelf: "flex-start",
    marginTop: 6,
    backgroundColor: foundation.primaryCta,
    borderRadius: radius.pill,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  bannerPillText: { color: foundation.primaryCtaText, fontWeight: "700" },
  widgetProgress: { flexDirection: "row", alignItems: "center", gap: 5 },
  widgetTrack: {
    flex: 1,
    height: 7,
    borderRadius: 5,
    backgroundColor: "#353940",
    overflow: "hidden",
  },
  widgetFill: { height: 7, borderRadius: 5, backgroundColor: home.accent },
  moreScreen: { flex: 1, backgroundColor: foundation.canvas },
  moreClose: { alignItems: "flex-end", paddingHorizontal: spacing.md },
  moreContent: { gap: spacing.md, padding: spacing.md, paddingBottom: spacing.xl },
  moreTitle: { color: foundation.textPrimary, fontSize: 25, fontWeight: "800" },
  actionGroup: {
    backgroundColor: foundation.surface,
    borderRadius: radius.lg,
    padding: spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: foundation.border,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 64,
    paddingVertical: spacing.xs,
  },
  container: {
    backgroundColor: foundation.canvas,
    flexGrow: 1,
    gap: spacing.md,
    padding: spacing.md,
    paddingBottom: spacing.xxl,
  },
  brandRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 44,
  },
  brandTitle: {
    color: foundation.textPrimary,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 0.3,
  },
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
    gap: spacing.xs,
    overflow: "hidden",
    paddingBottom: spacing.sm,
  },
  styledBalance: { paddingHorizontal: spacing.sm, borderRadius: radius.md },
  sahelTint: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, opacity: 0.3 },
  photoBalance: { justifyContent: "flex-end", minHeight: 156, padding: spacing.sm },
  customize: { alignSelf: "flex-start", justifyContent: "center", minHeight: 44 },
  customizeText: { color: foundation.textSecondary, fontSize: 12, fontWeight: "600" },
  balanceTopLine: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  eyebrow: {
    color: foundation.textSecondary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.15,
  },
  balance: {
    color: foundation.textPrimary,
    width: "100%",
    textAlign: "center",
    fontSize: 49,
    fontWeight: "800",
    letterSpacing: -1.6,
    fontVariant: ["tabular-nums"],
  },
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
  quickAction: { alignItems: "center", flex: 1, gap: spacing.xs },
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
  quickActionPrimary: {
    backgroundColor: foundation.textPrimary,
    borderColor: foundation.textPrimary,
  },
  sectionHeader: { alignItems: "flex-end", flexDirection: "row", justifyContent: "space-between" },
  heading: {
    color: foundation.textPrimary,
    fontSize: typography.heading,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  sectionCaption: { color: foundation.textTertiary, fontSize: 12, marginTop: 2 },
  sectionLink: { justifyContent: "center", minHeight: 44, paddingLeft: spacing.sm },
  sectionLinkText: { color: home.accent, fontSize: 13, fontWeight: "800" },
  activityList: {
    overflow: "hidden",
    backgroundColor: foundation.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: foundation.border,
    paddingHorizontal: spacing.sm,
  },
  bannerPreview: {
    alignItems: "center",
    backgroundColor: foundation.surface,
    borderRadius: radius.md,
    borderColor: foundation.border,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    paddingLeft: spacing.sm,
  },
  bannerGlyph: {
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: foundation.raisedSurface,
  },
  bannerCopy: { flex: 1, gap: 2 },
  bannerKicker: { color: home.accent, fontSize: 9, fontWeight: "800", letterSpacing: 0.9 },
  bannerTitle: { color: foundation.textPrimary, fontSize: 20, fontWeight: "800" },
  bannerCaption: { color: foundation.textSecondary, fontSize: 12 },
  bannerDismiss: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  bannerDismissLabel: { color: foundation.textSecondary, fontSize: 22 },
  activityHeading: { flex: 1 },
  emptyActivity: { color: foundation.textSecondary, fontSize: 13, paddingVertical: spacing.sm },
  activity: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    minHeight: 51,
    paddingVertical: spacing.xs,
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
  activityAmountColumn: { alignItems: "flex-end", gap: 3 },
  activityTitle: { color: foundation.textPrimary, fontSize: 14, fontWeight: "700" },
  activityDate: { color: foundation.textTertiary, fontSize: 12, fontWeight: "500" },
  credit: { color: foundation.positive, fontSize: 13, fontWeight: "800" },
  debit: { color: foundation.textPrimary, fontSize: 13, fontWeight: "800" },
  journeyGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginHorizontal: -spacing.xs,
    rowGap: spacing.xs,
  },
  journeyContainer: { paddingHorizontal: spacing.xs, width: "33.333%" },
  journeyWide: { width: "100%" },
  journeyTile: {
    alignItems: "stretch",
    overflow: "hidden",
    backgroundColor: foundation.surface,
    borderColor: foundation.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    gap: spacing.xs,
    minHeight: 100,
    padding: spacing.sm,
  },
  journeyCopy: { flex: 1, gap: 2 },
  journeyIcon: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderRadius: radius.pill,
    height: 32,
    justifyContent: "center",
    width: 32,
  },
  journeyLabel: { color: foundation.textPrimary, fontSize: 13, fontWeight: "700" },
  journeyCaption: { color: foundation.textSecondary, fontSize: 11, lineHeight: 15 },
});
