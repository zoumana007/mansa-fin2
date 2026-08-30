import {
  ActionButton,
  colors,
  ContentState,
  formatMinorAmount,
  radius,
  spacing,
  typography,
} from "@mansa/mobile-ui";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { merchantReceiptsCsv } from "../api/merchant-activity-export";
import { filterMerchantReceipts, sortMerchantReceipts } from "../api/merchant-activity-filter";
import type { MerchantActivityPeriod, MerchantActivitySort } from "../api/merchant-activity-filter";
import { getMerchantPaymentReceipt, listMerchantPaymentReceipts } from "../api/merchant-activity";
import type { MerchantPaymentReceipt } from "../api/merchant-activity";
import { merchantReceiptShareMessage } from "../api/merchant-receipt-share";

const activityPeriods: { label: string; value: MerchantActivityPeriod }[] = [
  { label: "7 jours", value: "P7D" },
  { label: "30 jours", value: "P30D" },
  { label: "Tout", value: "ALL" },
];
const activitySorts: { label: string; value: MerchantActivitySort }[] = [
  { label: "Plus récent", value: "NEWEST" },
  { label: "Plus ancien", value: "OLDEST" },
  { label: "Montant ↓", value: "AMOUNT_DESC" },
  { label: "Montant ↑", value: "AMOUNT_ASC" },
];

export function ProMerchantActivityScreen({ connectionState, session }: AgentRuntime) {
  const [receipts, setReceipts] = useState<MerchantPaymentReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<MerchantPaymentReceipt | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState<MerchantActivityPeriod>("P30D");
  const [sort, setSort] = useState<MerchantActivitySort>("NEWEST");
  const filteredReceipts = sortMerchantReceipts(
    filterMerchantReceipts(receipts, search, period),
    sort,
  );

  const load = useCallback(
    async (cursor?: string) => {
      if (connectionState !== "online" || session.merchant === undefined) return;
      setLoading(true);
      setError(null);
      try {
        const page = await listMerchantPaymentReceipts(session, period, cursor);
        setReceipts((current) =>
          cursor === undefined
            ? page.items
            : [
                ...current,
                ...page.items.filter((item) => !current.some(({ id }) => id === item.id)),
              ],
        );
        setNextCursor(page.nextCursor);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : "Activité du commerce indisponible.");
      } finally {
        setLoading(false);
      }
    },
    [connectionState, period, session],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const openReceipt = async (receiptId: string) => {
    setDetailLoading(true);
    setError(null);
    try {
      setSelectedReceipt(await getMerchantPaymentReceipt(session, receiptId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Détail de la transaction indisponible.");
    } finally {
      setDetailLoading(false);
    }
  };

  const exportReceipts = async () => {
    setError(null);
    try {
      await Share.share({
        message: merchantReceiptsCsv(filteredReceipts),
        title: `Transactions ${session.merchant?.tradeName ?? "MANSA Pro"}`,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Export des transactions indisponible.");
    }
  };

  const shareReceipt = async (receipt: MerchantPaymentReceipt) => {
    setError(null);
    try {
      await Share.share({
        message: merchantReceiptShareMessage(receipt, session.merchant?.tradeName ?? "MANSA Pro"),
        title: `Reçu ${receipt.reference}`,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Partage du reçu indisponible.");
    }
  };

  if (connectionState !== "online")
    return (
      <ContentState message="L’activité financière exige une connexion active." state="empty" />
    );
  if (session.merchant === undefined)
    return <ContentState message="Aucun espace Commerce autorisé." state="error" />;

  if (selectedReceipt !== null)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Détail de la transaction
        </Text>
        <View style={styles.card}>
          <Detail
            label="Montant"
            value={formatMinorAmount(selectedReceipt.amount, selectedReceipt.currencyCode)}
          />
          <Detail
            label="Frais"
            value={formatMinorAmount(selectedReceipt.feeAmount, selectedReceipt.currencyCode)}
          />
          <Detail
            label="Total"
            value={formatMinorAmount(selectedReceipt.totalAmount, selectedReceipt.currencyCode)}
          />
          <Detail label="Moyen" value={selectedReceipt.paymentType} />
          <Detail label="Statut" value={paymentStatusLabel(selectedReceipt.paymentStatus)} />
          <Detail label="Client" value={selectedReceipt.payerMasked} />
          <Detail label="Paiement" value={selectedReceipt.paymentReference} />
          <Detail label="Reçu" value={selectedReceipt.reference} />
          <Detail label="Référence support" value={selectedReceipt.supportReference} />
          <Detail label="Émis le" value={new Date(selectedReceipt.issuedAt).toLocaleString()} />
        </View>
        <ActionButton
          accessibilityHint="Ouvre le partage natif avec les informations sûres de ce reçu"
          onPress={() => void shareReceipt(selectedReceipt)}
        >
          Partager le reçu
        </ActionButton>
        <ActionButton
          accessibilityHint="Revient à la liste des transactions du commerce"
          onPress={() => {
            setSelectedReceipt(null);
          }}
          variant="secondary"
        >
          Retour aux transactions
        </ActionButton>
      </ScrollView>
    );

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Activité du commerce
      </Text>
      <Text style={styles.body}>
        Encaissements QR confirmés pour {session.merchant.tradeName}. Les payeurs sont masqués.
      </Text>
      <TextInput
        accessibilityLabel="Rechercher une transaction"
        autoCapitalize="none"
        onChangeText={setSearch}
        placeholder="Référence, client ou montant"
        placeholderTextColor={colors.textMuted}
        style={styles.search}
        value={search}
      />
      <View style={styles.periods}>
        {activityPeriods.map((item) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: period === item.value }}
            key={item.value}
            onPress={() => {
              setPeriod(item.value);
            }}
            style={[styles.period, period === item.value && styles.selectedPeriod]}
          >
            <Text style={[styles.periodText, period === item.value && styles.selectedPeriodText]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.filterLabel}>Trier par</Text>
      <View style={styles.sorts}>
        {activitySorts.map((item) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: sort === item.value }}
            key={item.value}
            onPress={() => {
              setSort(item.value);
            }}
            style={[styles.period, sort === item.value && styles.selectedPeriod]}
          >
            <Text style={[styles.periodText, sort === item.value && styles.selectedPeriodText]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <ActionButton
        accessibilityHint="Recharge les encaissements confirmés depuis le serveur"
        disabled={loading}
        onPress={() => void load()}
        variant="secondary"
      >
        {loading ? "Actualisation…" : "Actualiser"}
      </ActionButton>
      <ActionButton
        accessibilityHint="Ouvre le partage natif avec un export CSV des transactions affichées"
        disabled={loading || filteredReceipts.length === 0}
        onPress={() => void exportReceipts()}
        variant="secondary"
      >
        Exporter la vue
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      {loading && receipts.length === 0 ? (
        <ContentState message="Chargement des encaissements…" state="loading" />
      ) : receipts.length === 0 ? (
        <ContentState message="Aucun encaissement confirmé." state="empty" />
      ) : filteredReceipts.length === 0 ? (
        <ContentState message="Aucune transaction ne correspond à ces filtres." state="empty" />
      ) : (
        filteredReceipts.map((receipt) => (
          <Pressable
            accessibilityHint="Ouvre le détail complet de cette transaction"
            accessibilityRole="button"
            disabled={detailLoading}
            key={receipt.id}
            onPress={() => void openReceipt(receipt.id)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
          >
            <View style={styles.row}>
              <Text style={styles.amount}>
                {formatMinorAmount(receipt.amount, receipt.currencyCode)}
              </Text>
              <Text style={styles.status}>{paymentStatusLabel(receipt.paymentStatus)}</Text>
            </View>
            <Text style={styles.body}>Payeur : {receipt.payerMasked}</Text>
            <Text style={styles.reference}>Paiement : {receipt.paymentReference}</Text>
            <Text style={styles.reference}>Reçu : {receipt.reference}</Text>
            <Text style={styles.reference}>{new Date(receipt.issuedAt).toLocaleString()}</Text>
          </Pressable>
        ))
      )}
      {nextCursor === null ? null : (
        <ActionButton
          accessibilityHint="Charge la page suivante des transactions du commerce"
          disabled={loading}
          onPress={() => void load(nextCursor)}
          variant="secondary"
        >
          {loading ? "Chargement…" : "Charger la suite"}
        </ActionButton>
      )}
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.body}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function paymentStatusLabel(status: string): string {
  return status === "COMPLETED" ? "Confirmé" : status;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  status: { color: colors.primary, fontSize: typography.caption, fontWeight: "800" },
  reference: { color: colors.textMuted, fontSize: typography.caption },
  detailValue: {
    color: colors.text,
    flexShrink: 1,
    fontSize: typography.body,
    fontWeight: "700",
    textAlign: "right",
  },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  pressed: { opacity: 0.75 },
  search: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    fontSize: typography.body,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  periods: { flexDirection: "row", gap: spacing.sm },
  sorts: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  filterLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  period: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedPeriod: { backgroundColor: colors.primary, borderColor: colors.primary },
  periodText: { color: colors.textMuted, fontSize: typography.caption },
  selectedPeriodText: { color: colors.primaryText, fontWeight: "800" },
});
