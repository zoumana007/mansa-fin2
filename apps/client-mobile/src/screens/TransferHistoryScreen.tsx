import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import { cancelClientTransfer, transferStatusLabel } from "../api/transfers";
import type { ClientTransfer, ClientTransferReceipt } from "../api/transfers";
import { formatMinorAmount } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { OperationReceiptPreviewButton } from "../components/OperationReceiptPreviewButton";
import { readTransferHistory } from "../services/transfer-history";
import { colors, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";

type Props = ClientRuntime & { onReconfirmReviewedTransfer: (transfer: ClientTransfer) => void };

export function TransferHistoryScreen(props: Props) {
  const { session } = props;
  const scope = session === null ? null : [session.apiBaseUrl, session.payerWalletId];
  return <TransferHistory key={JSON.stringify(scope)} {...props} />;
}

function TransferHistory({ connectionState, onReconfirmReviewedTransfer, session }: Props) {
  const [transfers, setTransfers] = useState<ClientTransfer[] | null>(null);
  const [receipts, setReceipts] = useState<ClientTransferReceipt[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptError, setReceiptError] = useState(false);
  const generation = useRef(0);
  const cancelling = useRef(false);

  const cancel = async (transferId: string) => {
    if (session === null || connectionState !== "online" || cancelling.current) return;
    cancelling.current = true;
    const revision = ++generation.current;
    setLoading(true);
    setError(null);
    try {
      const confirmed = await cancelClientTransfer(session, transferId);
      if (revision !== generation.current) return;
      setTransfers(
        (previous) =>
          previous?.map((row) =>
            row.id === confirmed.id ? { ...row, status: confirmed.status } : row,
          ) ?? null,
      );
    } catch (caught) {
      if (revision === generation.current)
        setError(caught instanceof Error ? caught.message : "Annulation impossible.");
    } finally {
      cancelling.current = false;
      if (revision === generation.current) setLoading(false);
    }
  };

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const revision = ++generation.current;
    setLoading(true);
    setError(null);
    const next = await readTransferHistory(session);
    if (revision !== generation.current) return;
    if (next.transfers === null) setError("Impossible d’actualiser les virements.");
    else setTransfers(next.transfers);
    setReceipts(next.receipts);
    setReceiptError(next.receipts === null);
    setLoading(false);
  }, [connectionState, session]);

  const receiptsByTransferReference = useMemo(
    () => new Map(receipts?.map((receipt) => [receipt.transferReference, receipt])),
    [receipts],
  );

  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);

  if (session === null)
    return <ContentState message="Connectez-vous pour consulter vos transferts." state="empty" />;
  if (connectionState !== "online")
    return <ContentState message="Les transferts nécessitent une connexion." state="empty" />;
  if (loading && transfers === null)
    return <ContentState message="Chargement des transferts Mansa…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Transferts envoyés
      </Text>
      <Text style={styles.notice}>
        Cet historique présente uniquement les transferts initiés depuis votre compte.
      </Text>
      <ActionButton
        accessibilityHint="Recharge les transferts depuis Mansa"
        disabled={loading}
        onPress={() => void load()}
      >
        Actualiser
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      {receiptError && transfers !== null && transfers.length > 0 ? (
        <ContentState
          message="Les reçus n’ont pas pu être chargés. Actualisez pour réessayer."
          state="error"
        />
      ) : null}
      {transfers === null && error !== null ? null : transfers === null ||
        transfers.length === 0 ? (
        <ContentState message="Aucun transfert envoyé depuis ce compte." state="empty" />
      ) : (
        transfers.map((transfer) => {
          const receipt = receiptsByTransferReference.get(transfer.publicReference);
          return (
            <View key={transfer.id} style={styles.card}>
              <Text style={styles.label}>Destinataire</Text>
              <Text selectable style={styles.heading}>
                {transfer.recipientHandle}
              </Text>
              <Text style={styles.amount}>
                {formatMinorAmount(transfer.amount, transfer.currencyCode)}
              </Text>
              <Text style={styles.body}>Statut : {transferStatusLabel(transfer.status)}</Text>
              {transfer.message === null ? null : (
                <Text style={styles.body}>{transfer.message}</Text>
              )}
              <Text selectable style={styles.body}>
                Référence : {transfer.publicReference}
              </Text>
              <Text style={styles.body}>{new Date(transfer.createdAt).toLocaleString()}</Text>
              {transfer.status === "PENDING_CONFIRMATION" ? (
                <ActionButton
                  accessibilityHint="Affiche un nouveau devis avant de confirmer ce transfert approuvé"
                  disabled={loading || error !== null}
                  onPress={() => {
                    onReconfirmReviewedTransfer(transfer);
                  }}
                >
                  Obtenir un nouveau devis
                </ActionButton>
              ) : null}
              {transfer.status === "UNDER_REVIEW" || transfer.status === "PENDING_CONFIRMATION" ? (
                <ActionButton
                  accessibilityHint="Annule ce transfert non exécuté"
                  disabled={loading}
                  onPress={() => void cancel(transfer.id)}
                  variant="secondary"
                >
                  Annuler le transfert
                </ActionButton>
              ) : null}
              {receipt?.status !== "ISSUED" ? null : (
                <OperationReceiptPreviewButton
                  key={receipt.id}
                  session={session}
                  identity={{
                    kind: "TRANSFER",
                    id: receipt.id,
                    reference: receipt.reference,
                    operationReference: transfer.publicReference,
                    amount: transfer.amount,
                    currencyCode: transfer.currencyCode,
                  }}
                />
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: visual.foundations.canvas,
    flexGrow: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  notice: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  card: {
    borderBottomColor: visual.foundations.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    paddingBottom: spacing.md,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  amount: {
    color: visual.foundations.textPrimary,
    fontSize: typography.heading,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
  },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
});
