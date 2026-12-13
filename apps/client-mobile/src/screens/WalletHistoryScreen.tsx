import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AnalyticalSplitEditor } from "../components/AnalyticalSplitEditor";
import { TransactionAnnotationsEditor } from "../components/TransactionAnnotationsEditor";
import { ExpenseActivityCard, useExpenseActivity } from "../components/ExpenseActivityPanel";
import { mergeRecentExpenseActivity } from "../utils/recent-expense-activity";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from "react-native";
import { ClientModal as Modal } from "../components/ClientModal";
import { useClientMotionSettings } from "../components/ClientMotionPreferences";
import type { ClientRuntime } from "../api/client-session";
import { readOperationReceiptPreview } from "../services/operation-receipt-preview";
import {
  formatWalletAmount,
  getWalletSnapshot,
  searchWalletAnnotations,
  type WalletBalance,
  type WalletHistoryEntry,
} from "../api/wallet";
import { loadBalanceVisibility } from "../api/wallet-preferences";
import { ActionButton } from "../components/ActionButton";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { ContentState } from "../components/ContentState";
import { MansaIcon } from "../components/MansaIcon";
import { expenseCategoryOptions } from "../constants/expense-categories";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import {
  activityBalanceChanged,
  activityEntryAtOffset,
  filterWalletHistory,
  resolveActivityEntryIntent,
} from "../utils/wallet-history";
import { useActivityTick } from "../hooks/useActivityTick";
import type { WalletHistoryDirectionFilter, WalletHistorySort } from "../utils/wallet-history";
import { buildWalletHistorySupportDraft } from "../utils/transaction-support";
import type { TransactionSupportDraft } from "../utils/transaction-support";
import {
  listClientTransactionCategories,
  setClientTransactionCategory,
  type ClientTransactionCategory,
} from "../api/transaction-categories";
import { ActivityReceiptScreen } from "./ActivityReceiptScreen";
import type { ActivityReceipt } from "../utils/activity-receipt";
import type { ClientTransactionNote } from "../api/transaction-notes";
import type { ClientTransactionTag } from "../api/transaction-tags";
import { createDocumentRequestGate } from "../utils/document-request-gate";

const periodOptions = [
  { label: "Tout", value: null },
  { label: "7 jours", value: 7 },
  { label: "30 jours", value: 30 },
  { label: "90 jours", value: 90 },
] as const;
const activityTheme = clientSpaceThemes.home;

function operationStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    CANCELLED: "Annulée",
    COMPLETED: "Terminée",
    FAILED: "Échouée",
    INITIATED: "Initiée",
    PENDING: "En attente",
    PROCESSING: "En cours",
    REVERSED: "Annulée et reversée",
  };
  return labels[status] ?? status;
}

function operationTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    CASH: "Espèces",
    INTERNAL: "Mansa",
    PAYMENT: "Paiement",
    QR: "Paiement QR",
    TRANSFER: "Virement",
  };
  return labels[type] ?? type;
}

type WalletHistoryProps = ClientRuntime & {
  onBack: () => void;
  showBack?: boolean;
  activityMode?: boolean;
  activitySupplement?: (amountsVisible: boolean) => ReactNode;
  onOpenActivityExpense?: (reference: string) => void;
  initialSelectedEntryId?: string | null;
  onOpenSupport?: (draft: TransactionSupportDraft) => void;
  onSplitExpense?: (entry: WalletHistoryEntry) => void;
};

export function WalletHistoryScreen(props: WalletHistoryProps) {
  const session = props.session;
  if (session === null)
    return <ContentState message="Connectez-vous pour consulter votre historique." state="empty" />;
  return (
    <WalletHistoryContent
      key={JSON.stringify([session.apiBaseUrl, session.payerWalletId])}
      {...props}
    />
  );
}

function WalletHistoryContent({
  connectionState,
  onBack,
  session,
  showBack = true,
  activityMode = false,
  activitySupplement,
  onOpenActivityExpense,
  initialSelectedEntryId,
  onOpenSupport,
  onSplitExpense,
}: WalletHistoryProps) {
  const [entries, setEntries] = useState<WalletHistoryEntry[] | null>(null);
  const [balance, setBalance] = useState<WalletBalance | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(false);
  useEffect(() => {
    let active = true;
    void loadBalanceVisibility().then((visible) => {
      if (active) setBalanceVisible(visible);
    });
    return () => {
      active = false;
    };
  }, []);
  const displayAmount = (...values: Parameters<typeof formatWalletAmount>) =>
    balanceVisible ? formatWalletAmount(...values) : "Montant masqué";
  const motion = useClientMotionSettings();
  const vibration = motion?.ready === true && motion.preferences.vibration;
  const activitySound = motion?.ready === true && motion.preferences.activitySound;
  const [query, setQuery] = useState("");
  const [direction, setDirection] = useState<WalletHistoryDirectionFilter>("ALL");
  const [operationType, setOperationType] = useState("ALL");
  const [periodDays, setPeriodDays] = useState<number | null>(null);
  const [sort, setSort] = useState<WalletHistorySort>("NEWEST");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryReadFailed, setCategoryReadFailed] = useState(false);
  const [historyRequests] = useState(createDocumentRequestGate);
  const [categories, setCategories] = useState<Record<string, ClientTransactionCategory>>({});
  const [updatingCategoryId, setUpdatingCategoryId] = useState<string | null>(null);
  const categoryOperation = useRef<symbol | null>(null);
  const entryOffsets = useRef(new Map<string, number>());
  const monthOffsets = useRef(new Map<string, number>());
  const balanceCardHeight = useRef(0);
  const visibleEntryId = useRef<string | null>(null);
  const lastHistoricalFeedbackAt = useRef(0);
  const [historicalEntryId, setHistoricalEntryId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(!activityMode);
  const [filtersOpen, setFiltersOpen] = useState(!activityMode);
  const [selectedEntry, setSelectedEntry] = useState<WalletHistoryEntry | null>(null);
  const handledInitialEntry = useRef<string | null>(null);
  const [unavailableInitialEntry, setUnavailableInitialEntry] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<ActivityReceipt | null>(null);
  const feedbackAllowed =
    activityMode &&
    balanceVisible &&
    connectionState === "online" &&
    selectedEntry === null &&
    selectedReceipt === null;
  const playActivityTick = useActivityTick(feedbackAllowed && activitySound);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const receiptRequest = useRef<symbol | null>(null);
  const resetReceipt = useCallback(() => {
    receiptRequest.current = null;
    setSelectedReceipt(null);
    setReceiptError(null);
    setReceiptLoading(false);
  }, []);
  useEffect(() => {
    resetReceipt();
    return () => {
      receiptRequest.current = null;
    };
  }, [resetReceipt, connectionState, session]);
  const [detailActionsOpen, setDetailActionsOpen] = useState(false);
  const [technicalOpen, setTechnicalOpen] = useState(false);
  const [notes, setNotes] = useState<Record<string, ClientTransactionNote>>({});
  const [tags, setTags] = useState<Record<string, ClientTransactionTag[]>>({});
  const [annotationMode, setAnnotationMode] = useState<"note" | "tags" | null>(null);
  const [annotationSearchEntries, setAnnotationSearchEntries] = useState<WalletHistoryEntry[]>([]);
  const [annotationSearchCursor, setAnnotationSearchCursor] = useState<string | null>(null);
  const [annotationSearchLoading, setAnnotationSearchLoading] = useState(false);
  const [annotationSearchError, setAnnotationSearchError] = useState<string | null>(null);
  const annotationSearchRequest = useRef<symbol | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const splitBackAction = useRef<(() => void) | null>(null);
  useEffect(() => {
    setSplitOpen(false);
    setAnnotationMode(null);
    setDetailActionsOpen(false);
    setTechnicalOpen(false);
  }, [selectedEntry?.transaction.id]);
  const selectedSupportDraft = useMemo(
    () => (selectedEntry === null ? null : buildWalletHistorySupportDraft(selectedEntry)),
    [selectedEntry],
  );
  const hasReceipt = Boolean(
    selectedEntry?.operation?.receiptId && selectedEntry.operation.receiptReference,
  );
  const canSplitExpense =
    selectedEntry?.direction === "DEBIT" && selectedEntry.transaction.postedAt !== null;
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = historyRequests.begin("history");
    const categoriesCurrent = historyRequests.begin("categories");
    const annotationsCurrent = historyRequests.begin("annotations");
    setLoading(true);
    setError(null);
    setCategoryReadFailed(false);
    const categoryRead =
      categoryOperation.current === null
        ? listClientTransactionCategories(session).catch(() => null)
        : null;
    try {
      const snapshot = await getWalletSnapshot(session);
      if (!current()) return;
      visibleEntryId.current = null;
      setHistoricalEntryId(null);
      setBalance(snapshot.balance);
      setEntries(snapshot.history);
      if (annotationsCurrent()) {
        setNotes(
          Object.fromEntries(
            snapshot.history.flatMap(({ transaction }) =>
              transaction.personalNote === null || transaction.personalNote === undefined
                ? []
                : [[transaction.id, transaction.personalNote]],
            ),
          ),
        );
        setTags(
          Object.fromEntries(
            snapshot.history
              .filter(({ transaction }) => (transaction.personalTags?.length ?? 0) > 0)
              .map(({ transaction }) => [transaction.id, transaction.personalTags ?? []]),
          ),
        );
      }
    } catch (caught) {
      if (current())
        setError(caught instanceof Error ? caught.message : "Historique impossible à charger.");
      return;
    } finally {
      if (current()) setLoading(false);
    }
    if (categoryRead === null) return;
    const categoryList = await categoryRead;
    if (!current() || !categoriesCurrent()) return;
    if (categoryList === null) setCategoryReadFailed(true);
    else
      setCategories(
        Object.fromEntries(categoryList.map((category) => [category.transactionId, category])),
      );
  }, [connectionState, session, historyRequests]);
  const setCategory = async (transactionId: string, category: string) => {
    if (session === null || connectionState !== "online" || categoryOperation.current !== null)
      return;
    const operation = Symbol();
    categoryOperation.current = operation;
    const current = historyRequests.begin("category-write");
    historyRequests.invalidate("categories");
    setError(null);
    setUpdatingCategoryId(transactionId);
    try {
      const updated = await setClientTransactionCategory(session, transactionId, category);
      if (current()) setCategories((categories) => ({ ...categories, [transactionId]: updated }));
    } catch (caught) {
      if (current())
        setError(caught instanceof Error ? caught.message : "Catégorie impossible à enregistrer.");
    } finally {
      if (categoryOperation.current === operation) {
        categoryOperation.current = null;
        if (current()) setUpdatingCategoryId(null);
      }
    }
  };
  const openReceipt = async () => {
    const operation = selectedEntry?.operation;
    if (
      session === null ||
      selectedEntry === null ||
      !operation?.receiptReference ||
      receiptRequest.current !== null
    )
      return;
    if (connectionState !== "online" || !operation.receiptId) {
      setReceiptError("Reçu indisponible. Vérifiez la connexion et actualisez l’activité.");
      return;
    }
    const request = Symbol("receipt");
    receiptRequest.current = request;
    setReceiptLoading(true);
    setReceiptError(null);
    try {
      const receipt = await readOperationReceiptPreview(session, {
        kind: operation.kind,
        id: operation.receiptId,
        reference: operation.receiptReference,
        operationReference: operation.reference,
        currencyCode: selectedEntry.currencyCode,
      });
      if (receiptRequest.current === request) setSelectedReceipt(receipt);
    } catch {
      if (receiptRequest.current === request)
        setReceiptError("Impossible de consulter ce reçu. Réessayez depuis ce détail.");
    } finally {
      if (receiptRequest.current === request) {
        receiptRequest.current = null;
        setReceiptLoading(false);
      }
    }
  };
  useEffect(() => {
    setUpdatingCategoryId(null);
    void load();
    return () => {
      historyRequests.invalidate();
      categoryOperation.current = null;
    };
  }, [historyRequests, load]);
  const loadAnnotationSearch = useCallback(
    async (needle: string, cursor?: string) => {
      if (
        session === null ||
        connectionState !== "online" ||
        annotationSearchRequest.current !== null
      )
        return;
      const request = Symbol();
      annotationSearchRequest.current = request;
      setAnnotationSearchLoading(true);
      setAnnotationSearchError(null);
      try {
        const page = await searchWalletAnnotations(session, needle, cursor);
        if (annotationSearchRequest.current !== request) return;
        setAnnotationSearchEntries((current) => {
          const merged = new Map(
            (cursor === undefined ? [] : current).map((entry) => [entry.id, entry]),
          );
          for (const entry of page.items) merged.set(entry.id, entry);
          return [...merged.values()];
        });
        setAnnotationSearchCursor(page.nextCursor);
      } catch (caught) {
        if (annotationSearchRequest.current !== request) return;
        setAnnotationSearchError(
          caught instanceof Error
            ? caught.message
            : "La recherche dans tout l’historique est indisponible.",
        );
      } finally {
        if (annotationSearchRequest.current === request) {
          annotationSearchRequest.current = null;
          setAnnotationSearchLoading(false);
        }
      }
    },
    [connectionState, session],
  );
  useEffect(() => {
    const needle = query.trim();
    annotationSearchRequest.current = null;
    setAnnotationSearchEntries([]);
    setAnnotationSearchCursor(null);
    setAnnotationSearchError(null);
    if (needle.length < 2 || connectionState !== "online") {
      setAnnotationSearchLoading(false);
      return;
    }
    setAnnotationSearchLoading(true);
    const timeout = setTimeout(() => {
      void loadAnnotationSearch(needle);
    }, 350);
    return () => {
      clearTimeout(timeout);
      annotationSearchRequest.current = null;
    };
  }, [connectionState, loadAnnotationSearch, query]);
  useEffect(() => {
    handledInitialEntry.current = null;
    setUnavailableInitialEntry(null);
    resetReceipt();
    setSelectedEntry(null);
  }, [initialSelectedEntryId, resetReceipt]);
  useEffect(() => {
    if (connectionState !== "online" || loading || error !== null) return;
    const intent = resolveActivityEntryIntent(
      initialSelectedEntryId,
      handledInitialEntry.current,
      entries,
    );
    if (intent === null) return;
    handledInitialEntry.current = intent.entryId;
    if (intent.entry === null) setUnavailableInitialEntry(intent.entryId);
    else setSelectedEntry(intent.entry);
  }, [connectionState, entries, error, initialSelectedEntryId, loading]);
  const operationTypes = useMemo(
    () => Array.from(new Set((entries ?? []).map((entry) => entry.transaction.type))).sort(),
    [entries],
  );
  const searchableEntries = useMemo(() => {
    const merged = new Map((entries ?? []).map((entry) => [entry.id, entry]));
    for (const entry of annotationSearchEntries) {
      if (!merged.has(entry.id)) merged.set(entry.id, entry);
    }
    return [...merged.values()].map((entry) => ({
      ...entry,
      transaction: {
        ...entry.transaction,
        personalNote: notes[entry.transaction.id] ?? entry.transaction.personalNote ?? null,
        personalTags: tags[entry.transaction.id] ?? entry.transaction.personalTags ?? [],
      },
    }));
  }, [annotationSearchEntries, entries, notes, tags]);
  const filtered = useMemo(
    () =>
      filterWalletHistory(searchableEntries, {
        categories,
        direction,
        operationType,
        periodDays,
        query,
        sort,
      }),
    [categories, direction, operationType, periodDays, query, searchableEntries, sort],
  );
  const activityMonths = useMemo(() => {
    if (sort === "AMOUNT_ASC" || sort === "AMOUNT_DESC")
      return [{ key: "amount", label: "Par montant", entries: filtered }];
    const months = new Map<string, { key: string; label: string; entries: WalletHistoryEntry[] }>();
    for (const entry of filtered) {
      const date = new Date(entry.transaction.effectiveAt);
      const key = `${String(date.getFullYear())}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const existing = months.get(key);
      if (existing !== undefined) existing.entries.push(entry);
      else
        months.set(key, {
          key,
          label: date.toLocaleDateString("fr-FR", { month: "long", year: "numeric" }),
          entries: [entry],
        });
    }
    return [...months.values()];
  }, [filtered, sort]);
  const recentExpenses = useExpenseActivity(
    { session, connectionState },
    null,
    activityMode && activitySupplement === undefined && onOpenActivityExpense !== undefined,
  );
  const mergedActivity = useMemo(
    () =>
      mergeRecentExpenseActivity(
        filtered,
        activityMode &&
          activitySupplement === undefined &&
          direction === "ALL" &&
          operationType === "ALL" &&
          sort !== "AMOUNT_ASC" &&
          sort !== "AMOUNT_DESC"
          ? recentExpenses.rows
          : [],
        { oldest: sort === "OLDEST", query, periodDays, amountsVisible: balanceVisible },
      ),
    [
      filtered,
      activityMode,
      activitySupplement,
      direction,
      operationType,
      sort,
      recentExpenses.rows,
      query,
      periodDays,
      balanceVisible,
    ],
  );
  const recentMonths =
    sort === "AMOUNT_ASC" || sort === "AMOUNT_DESC"
      ? activityMonths.map(({ entries: ledger, ...month }) => ({
          ...month,
          rows: ledger.map((value) => ({ kind: "ledger" as const, value })),
        }))
      : mergedActivity.months;
  const historicalEntry = useMemo(
    () => filtered.find((entry) => entry.id === historicalEntryId) ?? null,
    [filtered, historicalEntryId],
  );
  const historicalBalance = historicalEntry?.accountingBalanceAfter ?? null;
  const historicalCurrency = historicalEntry?.currencyCode ?? balance?.currencyCode;
  useEffect(() => {
    visibleEntryId.current = null;
    setHistoricalEntryId(null);
  }, [direction, operationType, periodDays, query, sort]);
  const updateVisibleHistoricalBalance = useCallback(
    (offsetY: number) => {
      if (!activityMode || filtered.length === 0) return;
      const viewportTop = offsetY + balanceCardHeight.current + 12;
      const candidate = activityEntryAtOffset(
        activityMonths,
        monthOffsets.current,
        entryOffsets.current,
        viewportTop,
      );
      if (candidate !== visibleEntryId.current) {
        const previous = filtered.find(({ id }) => id === visibleEntryId.current);
        visibleEntryId.current = candidate;
        setHistoricalEntryId(candidate);
        if (!feedbackAllowed || (!vibration && !activitySound) || candidate === null) return;
        const now = Date.now();
        const next = filtered.find(({ id }) => id === candidate);
        if (
          next !== undefined &&
          now - lastHistoricalFeedbackAt.current >= 120 &&
          activityBalanceChanged(
            previous === undefined
              ? balance === null
                ? null
                : {
                    amount: balance.accountingBalance,
                    currency: balance.currencyCode,
                    exact: balance.exactAccountingBalance,
                  }
              : {
                  amount: previous.accountingBalanceAfter,
                  currency: previous.currencyCode,
                  exact: previous.exactAccountingBalanceAfter,
                },
            {
              amount: next.accountingBalanceAfter,
              currency: next.currencyCode,
              exact: next.exactAccountingBalanceAfter,
            },
          )
        ) {
          lastHistoricalFeedbackAt.current = now;
          if (vibration) Vibration.vibrate(4);
          if (activitySound) playActivityTick();
        }
      }
    },
    [
      activityMode,
      activityMonths,
      activitySound,
      balance,
      feedbackAllowed,
      filtered,
      playActivityTick,
      vibration,
    ],
  );
  const goBackFromDetail = () => {
    if (splitOpen || annotationMode !== null) {
      if (splitBackAction.current !== null) splitBackAction.current();
      else {
        setSplitOpen(false);
        setAnnotationMode(null);
      }
      return;
    }
    setDetailActionsOpen(false);
    setTechnicalOpen(false);
    resetReceipt();
    setSelectedEntry(null);
  };
  const filterControls = (
    <>
      <Text style={styles.filterLabel}>Période</Text>
      <FilterRow
        options={periodOptions.map((option) => ({
          label: option.label,
          value: String(option.value),
        }))}
        selected={String(periodDays)}
        onSelect={(value) => {
          setPeriodDays(value === "null" ? null : Number(value));
        }}
      />
      <Text style={styles.filterLabel}>Mouvement</Text>
      <FilterRow
        options={[
          { label: "Tous", value: "ALL" },
          { label: "Entrées", value: "CREDIT" },
          { label: "Sorties", value: "DEBIT" },
        ]}
        selected={direction}
        onSelect={(value) => {
          setDirection(value as WalletHistoryDirectionFilter);
        }}
      />
      {operationTypes.length === 0 ? null : (
        <>
          <Text style={styles.filterLabel}>Type</Text>
          <FilterRow
            options={[
              { label: "Tous", value: "ALL" },
              ...operationTypes.map((type) => ({ label: operationTypeLabel(type), value: type })),
            ]}
            selected={operationType}
            onSelect={setOperationType}
          />
        </>
      )}
      <Text style={styles.filterLabel}>Tri</Text>
      <FilterRow
        options={[
          { label: "Récentes", value: "NEWEST" },
          { label: "Anciennes", value: "OLDEST" },
          { label: "Montant ↓", value: "AMOUNT_DESC" },
          { label: "Montant ↑", value: "AMOUNT_ASC" },
        ]}
        selected={sort}
        onSelect={(value) => {
          setSort(value as WalletHistorySort);
        }}
      />
      <ActionButton
        accessibilityHint="Recharge l’historique depuis Mansa"
        disabled={loading}
        onPress={() => void load()}
      >
        {loading ? "Actualisation…" : "Actualiser"}
      </ActionButton>
    </>
  );
  if (selectedReceipt !== null && session !== null && connectionState === "online") {
    return (
      <ActivityReceiptScreen
        onBack={() => {
          setSelectedReceipt(null);
        }}
        receipt={selectedReceipt}
        session={session}
      />
    );
  }
  if (session === null)
    return <ContentState message="Connectez-vous pour consulter votre historique." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState
        message="L’historique nécessite une connexion afin d’éviter une information périmée."
        state="empty"
      />
    );
  return (
    <ScrollView
      contentContainerStyle={styles.container}
      onScroll={(event) => {
        updateVisibleHistoricalBalance(event.nativeEvent.contentOffset.y);
      }}
      scrollEventThrottle={16}
      stickyHeaderIndices={activityMode && balance !== null ? [1] : []}
    >
      <View style={styles.activityHeader}>
        {!showBack ? null : (
          <ActionButton
            accessibilityHint="Retourne à l’accueil"
            onPress={onBack}
            variant="secondary"
          >
            Retour
          </ActionButton>
        )}
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>
            {activityMode ? "Activité" : "Historique du wallet"}
          </Text>
          {!activityMode ? null : (
            <View style={styles.headerActions}>
              <GlassActionButton
                accessibilityLabel="Rechercher dans l’activité"
                onPress={() => {
                  setSearchOpen((current) => !current);
                }}
                shape="circle"
              >
                <MansaIcon color={colors.text} name="search" />
              </GlassActionButton>
              <GlassActionButton
                accessibilityLabel="Afficher les filtres d’activité"
                onPress={() => {
                  setFiltersOpen((current) => !current);
                }}
                shape="circle"
              >
                <MansaIcon color={colors.text} name="filter" />
              </GlassActionButton>
            </View>
          )}
        </View>
      </View>
      {!activityMode || balance === null ? null : (
        <View
          accessibilityLabel="Solde comptable historique"
          onLayout={(event) => {
            balanceCardHeight.current = event.nativeEvent.layout.height;
          }}
          style={styles.balanceCard}
        >
          <Text style={styles.balanceLabel}>
            {historicalEntry === null
              ? "Solde comptable actuel"
              : "Solde après l’opération visible"}
          </Text>
          <Text style={styles.balanceValue}>
            {historicalEntry !== null && historicalBalance === null
              ? "Non disponible"
              : displayAmount(
                  historicalBalance ?? balance.accountingBalance,
                  historicalCurrency ?? balance.currencyCode,
                  historicalEntry === null
                    ? balance.exactAccountingBalance
                    : historicalEntry.exactAccountingBalanceAfter,
                )}
          </Text>
          <Text style={styles.balanceHint}>
            {historicalEntry === null
              ? "Faites défiler l’activité pour consulter les soldes historiques."
              : historicalBalance === null
                ? "Le Ledger n’a pas fourni de solde pour cette opération."
                : "Montant issu du Ledger, sans calcul effectué par l’application."}
          </Text>
        </View>
      )}
      {activityMode ? activitySupplement?.(balanceVisible) : null}
      {!searchOpen ? null : (
        <TextInput
          accessibilityLabel="Rechercher une transaction"
          onChangeText={(value) => {
            if (value !== query) annotationSearchRequest.current = null;
            setQuery(value);
          }}
          maxLength={80}
          placeholder="Référence, libellé ou montant"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={query}
        />
      )}
      {!filtersOpen ? null : activityMode ? (
        <Modal
          animationType="slide"
          onRequestClose={() => {
            setFiltersOpen(false);
          }}
          transparent
          visible
        >
          <View style={styles.modalBackdrop}>
            <View accessibilityViewIsModal style={styles.filtersSheet}>
              <View style={styles.sheetHeader}>
                <Text accessibilityRole="header" style={styles.heading}>
                  Filtrer l’activité
                </Text>
                <GlassActionButton
                  accessibilityLabel="Fermer les filtres"
                  onPress={() => {
                    setFiltersOpen(false);
                  }}
                  shape="circle"
                >
                  <MansaIcon color={colors.text} name="close" />
                </GlassActionButton>
              </View>
              {filterControls}
            </View>
          </View>
        </Modal>
      ) : (
        filterControls
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      {unavailableInitialEntry !== null && unavailableInitialEntry === initialSelectedEntryId ? (
        <ContentState
          message="Cette opération ne figure plus dans l’activité récente. Consultez vos relevés pour retrouver une opération plus ancienne."
          state="empty"
        />
      ) : null}
      {categoryReadFailed ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Catégories indisponibles. Les transactions restent consultables.
        </Text>
      ) : null}
      {annotationSearchError === null ? null : (
        <ContentState message={annotationSearchError} state="error" />
      )}
      {annotationSearchError !== null && annotationSearchCursor === null ? (
        <ActionButton
          accessibilityHint="Relance la recherche dans tout l’historique"
          onPress={() => void loadAnnotationSearch(query.trim())}
          variant="secondary"
        >
          Réessayer la recherche
        </ActionButton>
      ) : null}
      {query.trim().length < 2 || !annotationSearchLoading ? null : (
        <Text style={styles.body}>Recherche dans tout l’historique…</Text>
      )}
      {activityMode && activitySupplement === undefined && recentExpenses.state === "error" ? (
        <ActionButton
          accessibilityHint="Recharge les dépenses partagées"
          variant="secondary"
          onPress={() => void recentExpenses.load()}
        >
          Réessayer les partages
        </ActionButton>
      ) : null}
      {entries === null && (!activityMode || recentMonths.length === 0) ? (
        loading ? (
          <ContentState message="Chargement de l’historique…" state="loading" />
        ) : null
      ) : filtered.length === 0 && (!activityMode || recentMonths.length === 0) ? (
        annotationSearchLoading || annotationSearchError !== null ? null : (
          <ContentState
            message="Aucune transaction ne correspond à cette recherche."
            state="empty"
          />
        )
      ) : activityMode ? (
        recentMonths.map((month) => (
          <View
            collapsable={false}
            key={month.key}
            onLayout={(event) => {
              monthOffsets.current.set(month.key, event.nativeEvent.layout.y);
            }}
            style={styles.monthSection}
          >
            <Text style={styles.monthTitle}>{month.label}</Text>
            {month.rows.map((row) => {
              if (row.kind === "expense")
                return onOpenActivityExpense === undefined ? null : (
                  <ExpenseActivityCard
                    key={`expense:${row.value.id}`}
                    row={row.value}
                    amountsVisible={balanceVisible}
                    onOpenRequest={onOpenActivityExpense}
                  />
                );
              const entry = row.value;
              return (
                <View
                  collapsable={false}
                  key={entry.id}
                  onLayout={(event) => {
                    entryOffsets.current.set(entry.id, event.nativeEvent.layout.y);
                  }}
                >
                  <GlassPanel accentColor={activityTheme.accent}>
                    <MotionPressable
                      accessibilityLabel={`${entry.transaction.description || entry.label}, ${balanceVisible ? `${entry.direction === "CREDIT" ? "entrée" : "sortie"} ` : ""}${displayAmount(entry.amount, entry.currencyCode, entry.exactAmount)}`}
                      accessibilityHint="Ouvre le détail de cette opération"
                      onPress={() => {
                        handledInitialEntry.current = initialSelectedEntryId ?? null;
                        setUnavailableInitialEntry(null);
                        setDetailActionsOpen(false);
                        resetReceipt();
                        setSelectedEntry(entry);
                      }}
                      style={styles.activityCard}
                    >
                      <Text style={styles.heading}>
                        {entry.transaction.description || entry.label}
                      </Text>
                      {mergedActivity.byLedger.has(entry.transaction.id) ? (
                        <Text style={styles.body}>Dépense partagée · Part réglée</Text>
                      ) : null}
                      <Text style={entry.direction === "CREDIT" ? styles.credit : styles.debit}>
                        {balanceVisible ? (entry.direction === "CREDIT" ? "+" : "−") : ""}
                        {displayAmount(entry.amount, entry.currencyCode, entry.exactAmount)}
                      </Text>
                      <Text style={styles.body}>
                        {activityDayLabel(entry.transaction.effectiveAt)} ·{" "}
                        {new Date(entry.transaction.effectiveAt).toLocaleTimeString("fr-FR", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </Text>
                      <Text selectable style={styles.body}>
                        Référence :{" "}
                        {entry.reference ?? entry.transaction.businessReference ?? "Non disponible"}
                      </Text>
                      {entry.direction !== "DEBIT" ? null : (
                        <>
                          <Text style={styles.body}>
                            Catégorie :{" "}
                            {categories[entry.transaction.id]?.category ?? "Non définie"}
                          </Text>
                          <FilterRow
                            disabled={updatingCategoryId !== null}
                            onSelect={(category) => {
                              void setCategory(entry.transaction.id, category);
                            }}
                            options={expenseCategoryOptions}
                            selected={categories[entry.transaction.id]?.category ?? ""}
                          />
                          {updatingCategoryId === entry.transaction.id ? (
                            <Text style={styles.body}>Enregistrement…</Text>
                          ) : null}
                        </>
                      )}
                    </MotionPressable>
                  </GlassPanel>
                </View>
              );
            })}
          </View>
        ))
      ) : (
        filtered.map((entry) => (
          <View key={entry.id} style={styles.card}>
            <Text style={styles.heading}>{entry.transaction.description || entry.label}</Text>
            <Text style={entry.direction === "CREDIT" ? styles.credit : styles.debit}>
              {balanceVisible ? (entry.direction === "CREDIT" ? "+" : "−") : ""}
              {displayAmount(entry.amount, entry.currencyCode, entry.exactAmount)}
            </Text>
            <Text style={styles.body}>
              {new Date(entry.transaction.effectiveAt).toLocaleString()}
            </Text>
          </View>
        ))
      )}
      {annotationSearchCursor === null ? null : (
        <ActionButton
          accessibilityHint="Charge la page suivante des notes et tags correspondants"
          disabled={annotationSearchLoading}
          onPress={() => {
            void loadAnnotationSearch(query.trim(), annotationSearchCursor);
          }}
          variant="secondary"
        >
          {annotationSearchLoading ? "Chargement…" : "Charger plus de résultats"}
        </ActionButton>
      )}
      {!showBack ? null : (
        <ActionButton
          accessibilityHint="Revient à l’accueil Mansa"
          onPress={onBack}
          variant="secondary"
        >
          Retour à l’accueil
        </ActionButton>
      )}
      <Modal
        animationType="slide"
        onRequestClose={goBackFromDetail}
        transparent
        visible={selectedEntry !== null}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View accessibilityViewIsModal style={styles.detailSheet}>
            <View style={styles.detailHeader}>
              <GlassActionButton
                accessibilityLabel={
                  splitOpen || annotationMode !== null
                    ? "Revenir au détail de l’activité"
                    : "Fermer le détail de l’activité"
                }
                onPress={goBackFromDetail}
                shape="circle"
              >
                <MansaIcon
                  color={colors.text}
                  name={splitOpen || annotationMode !== null ? "chevronLeft" : "close"}
                />
              </GlassActionButton>
              <Text accessibilityRole="header" style={styles.heading}>
                Détail
              </Text>
              {selectedEntry !== null && !splitOpen && annotationMode === null ? (
                <GlassActionButton
                  accessibilityLabel="Afficher les actions de l’opération"
                  onPress={() => {
                    setDetailActionsOpen((current) => !current);
                  }}
                  shape="circle"
                >
                  <MansaIcon color={colors.text} name="more" />
                </GlassActionButton>
              ) : (
                <View style={styles.actionPlaceholder} />
              )}
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: spacing.md }}
            >
              {receiptError === null ? null : <ContentState message={receiptError} state="error" />}
              {selectedEntry === null ? null : splitOpen ? (
                <AnalyticalSplitEditor
                  key={`${selectedEntry.transaction.id}:${session.payerWalletId}`}
                  session={session}
                  transactionId={selectedEntry.transaction.id}
                  backAction={splitBackAction}
                  onBack={() => {
                    setSplitOpen(false);
                  }}
                />
              ) : annotationMode !== null ? (
                <TransactionAnnotationsEditor
                  key={`${selectedEntry.transaction.id}:${session.payerWalletId}:${annotationMode}`}
                  session={session}
                  transactionId={selectedEntry.transaction.id}
                  mode={annotationMode}
                  initialNote={
                    notes[selectedEntry.transaction.id]?.body ??
                    selectedEntry.transaction.personalNote?.body ??
                    ""
                  }
                  tags={
                    tags[selectedEntry.transaction.id] ??
                    selectedEntry.transaction.personalTags ??
                    []
                  }
                  onNote={(note) => {
                    historyRequests.invalidate("annotations");
                    setNotes((current) => ({ ...current, [note.transactionId]: note }));
                  }}
                  onTags={(updated) => {
                    historyRequests.invalidate("annotations");
                    setTags((current) => ({ ...current, [selectedEntry.transaction.id]: updated }));
                  }}
                  backAction={splitBackAction}
                  onBack={() => {
                    setAnnotationMode(null);
                  }}
                />
              ) : (
                <>
                  {error === null ? null : (
                    <Text accessibilityRole="alert" style={styles.body}>
                      {error}
                    </Text>
                  )}
                  {!detailActionsOpen ? null : (
                    <View style={styles.actionPopover}>
                      <ActionButton
                        accessibilityHint="Affiche ou replie les références techniques de la transaction"
                        onPress={() => {
                          setTechnicalOpen((open) => !open);
                          setDetailActionsOpen(false);
                        }}
                        variant="secondary"
                      >
                        {technicalOpen ? "Masquer les détails techniques" : "Détails techniques"}
                      </ActionButton>
                      {onOpenSupport === undefined || selectedSupportDraft === null ? null : (
                        <ActionButton
                          accessibilityHint="Préremplit une demande de support sans l’envoyer"
                          onPress={() => {
                            onOpenSupport(selectedSupportDraft);
                          }}
                          variant="secondary"
                        >
                          Obtenir de l’aide
                        </ActionButton>
                      )}
                      {canSplitExpense ? (
                        <ActionButton
                          accessibilityHint="Ouvre la répartition analytique"
                          onPress={() => {
                            setDetailActionsOpen(false);
                            setSplitOpen(true);
                          }}
                        >
                          Répartition analytique
                        </ActionButton>
                      ) : null}
                      <ActionButton
                        accessibilityHint="Ouvre votre note personnelle"
                        variant="secondary"
                        onPress={() => {
                          setDetailActionsOpen(false);
                          setAnnotationMode("note");
                        }}
                      >
                        Ajouter une note
                      </ActionButton>
                      <ActionButton
                        accessibilityHint="Ouvre vos tags personnels"
                        variant="secondary"
                        onPress={() => {
                          setDetailActionsOpen(false);
                          setAnnotationMode("tags");
                        }}
                      >
                        Mes tags
                      </ActionButton>
                    </View>
                  )}
                  <Text accessibilityRole="header" style={styles.heading}>
                    {selectedEntry.transaction.description || selectedEntry.label}
                  </Text>
                  <Text style={selectedEntry.direction === "CREDIT" ? styles.credit : styles.debit}>
                    {balanceVisible ? (selectedEntry.direction === "CREDIT" ? "+" : "−") : ""}
                    {displayAmount(
                      selectedEntry.amount,
                      selectedEntry.currencyCode,
                      selectedEntry.exactAmount,
                    )}
                  </Text>
                  <Text style={styles.body}>
                    Date : {new Date(selectedEntry.transaction.effectiveAt).toLocaleString("fr-FR")}
                  </Text>
                  {hasReceipt ? (
                    <ActionButton
                      accessibilityHint="Charge le reçu Mansa authentifié de cette opération"
                      disabled={receiptLoading}
                      onPress={() => void openReceipt()}
                      variant="secondary"
                    >
                      {receiptLoading ? "Chargement du reçu…" : "Reçu / Justificatif"}
                    </ActionButton>
                  ) : null}
                  <GlassPanel accentColor={activityTheme.accent}>
                    <Text style={styles.detailLabel}>Catégorie</Text>
                    <Text style={styles.body}>
                      {categories[selectedEntry.transaction.id]?.category ?? "Non définie"}
                    </Text>
                  </GlassPanel>
                  <GlassPanel accentColor={activityTheme.accent}>
                    <Text style={styles.detailLabel}>Vos annotations</Text>
                    <Text style={styles.body}>
                      {notes[selectedEntry.transaction.id]?.body ??
                        selectedEntry.transaction.personalNote?.body ??
                        "Aucune note personnelle."}
                    </Text>
                    <Text style={styles.body}>
                      {(
                        tags[selectedEntry.transaction.id] ??
                        selectedEntry.transaction.personalTags ??
                        []
                      )
                        .map((tag) => `#${tag.tag}`)
                        .join(" · ") || "Aucun tag personnel."}
                    </Text>
                  </GlassPanel>
                  {!canSplitExpense || onSplitExpense === undefined ? null : (
                    <GlassPanel accentColor={activityTheme.accent}>
                      <ActionButton
                        accessibilityHint="Crée un partage relié à cette dépense débitée"
                        onPress={() => {
                          onSplitExpense(selectedEntry);
                        }}
                      >
                        Diviser la dépense
                      </ActionButton>
                    </GlassPanel>
                  )}
                  <GlassPanel accentColor={activityTheme.accent}>
                    <Text style={styles.detailLabel}>Référence</Text>
                    <Text selectable style={styles.body}>
                      {selectedEntry.reference ??
                        selectedEntry.transaction.businessReference ??
                        "Non disponible"}
                    </Text>
                  </GlassPanel>
                  {selectedEntry.operation === null ||
                  selectedEntry.operation === undefined ? null : (
                    <GlassPanel accentColor={activityTheme.accent}>
                      <Text style={styles.detailLabel}>Opération</Text>
                      <Text style={styles.body}>
                        Opération :{" "}
                        {selectedEntry.operation.kind === "TRANSFER"
                          ? "Virement Mansa"
                          : "Paiement"}
                      </Text>
                      <Text style={styles.body}>
                        Statut : {operationStatusLabel(selectedEntry.operation.status)}
                      </Text>
                      <Text style={styles.body}>
                        Frais :{" "}
                        {displayAmount(
                          selectedEntry.operation.feeAmount,
                          selectedEntry.currencyCode,
                        )}
                      </Text>
                    </GlassPanel>
                  )}
                  {!technicalOpen ? null : (
                    <GlassPanel accentColor={activityTheme.accent}>
                      <Text accessibilityRole="header" style={styles.detailLabel}>
                        Détails techniques
                      </Text>
                      <Text selectable style={styles.body}>
                        Transaction : {selectedEntry.transaction.id}
                      </Text>
                      {selectedEntry.operation == null ? null : (
                        <Text selectable style={styles.body}>
                          Référence de l’opération : {selectedEntry.operation.reference}
                        </Text>
                      )}
                    </GlassPanel>
                  )}
                  <GlassPanel accentColor={activityTheme.accent}>
                    <Text style={styles.detailLabel}>Solde après opération</Text>
                    <Text style={styles.heading}>
                      {selectedEntry.accountingBalanceAfter === undefined
                        ? "Non disponible"
                        : displayAmount(
                            selectedEntry.accountingBalanceAfter,
                            selectedEntry.currencyCode,
                            selectedEntry.exactAccountingBalanceAfter,
                          )}
                    </Text>
                  </GlassPanel>
                </>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

function activityDayLabel(value: string): string {
  const date = new Date(value);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (other: Date) =>
    date.getFullYear() === other.getFullYear() &&
    date.getMonth() === other.getMonth() &&
    date.getDate() === other.getDate();
  if (sameDay(today)) return "Aujourd’hui";
  if (sameDay(yesterday)) return "Hier";
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
}

function FilterRow({
  disabled = false,
  onSelect,
  options,
  selected,
}: {
  disabled?: boolean;
  onSelect: (value: string) => void;
  options: readonly { label: string; value: string }[];
  selected: string;
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.filterRow}
      horizontal
      showsHorizontalScrollIndicator={false}
    >
      {options.map((option) => (
        <MotionPressable
          accessibilityLabel={option.label}
          accessibilityRole="radio"
          accessibilityState={{ disabled, selected: selected === option.value }}
          disabled={disabled}
          key={option.value}
          onPress={() => {
            onSelect(option.value);
          }}
          style={[styles.chip, selected === option.value && styles.chipSelected]}
        >
          <Text style={[styles.chipText, selected === option.value && styles.chipTextSelected]}>
            {option.label}
          </Text>
        </MotionPressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  activityHeader: { gap: spacing.lg },
  titleRow: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  headerActions: { flexDirection: "row", gap: spacing.sm },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: activityTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  filterLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  filterRow: { gap: spacing.sm },
  chip: {
    backgroundColor: colors.surfaceGlass,
    borderColor: activityTheme.accent,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  chipSelected: { backgroundColor: activityTheme.glow, borderColor: activityTheme.accent },
  chipText: { color: colors.text, fontSize: typography.caption, fontWeight: "700" },
  chipTextSelected: { color: activityTheme.accent },
  card: {
    backgroundColor: colors.surfaceGlass,
    borderColor: activityTheme.accent,
    borderWidth: 1,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  activityCard: { gap: spacing.sm },
  heading: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  detailLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "800" },
  noteInput: {
    backgroundColor: activityTheme.glow,
    borderColor: activityTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 72,
    padding: spacing.sm,
  },
  credit: { color: colors.focus, fontSize: typography.heading, fontWeight: "800" },
  debit: { color: colors.danger, fontSize: typography.heading, fontWeight: "800" },
  balanceCard: {
    backgroundColor: colors.surface,
    borderColor: activityTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.xs,
    padding: spacing.lg,
  },
  balanceLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  balanceValue: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  balanceHint: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  monthSection: { gap: spacing.sm },
  monthTitle: {
    color: colors.text,
    fontSize: typography.body,
    fontWeight: "800",
    textTransform: "capitalize",
  },
  modalBackdrop: { backgroundColor: "rgba(3, 8, 20, 0.62)", flex: 1, justifyContent: "flex-end" },
  filtersSheet: {
    backgroundColor: colors.surfaceRaised,
    borderColor: activityTheme.accent,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.md,
    maxHeight: "78%",
    padding: spacing.lg,
  },
  sheetHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  detailSheet: {
    maxHeight: "95%",
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    padding: spacing.md,
  },
  detailHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  actionPopover: {
    alignSelf: "flex-end",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    maxWidth: 240,
    padding: spacing.sm,
  },
  actionPlaceholder: { height: 44, width: 44 },
});
