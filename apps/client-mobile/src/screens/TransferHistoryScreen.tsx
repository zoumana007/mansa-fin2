import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  cancelClientTransfer,
  getClientTransferReceipts,
  getClientTransfers,
  transferStatusLabel,
} from "../api/transfers";
import type { ClientTransfer, ClientTransferReceipt } from "../api/transfers";
import { formatMinorAmount } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { OperationReceiptPdfButton } from "../components/OperationReceiptPdfButton";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function TransferHistoryScreen({
  connectionState,
  onReconfirmReviewedTransfer,
  session,
}: ClientRuntime & { onReconfirmReviewedTransfer: (transfer: ClientTransfer) => void }) {
  const [transfers, setTransfers] = useState<ClientTransfer[] | null>(null);
  const [receipts, setReceipts] = useState<ClientTransferReceipt[] | null>(null);
  const [selectedReceipt, setSelectedReceipt] = useState<ClientTransferReceipt | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cancel = async (transferId: string) => {
    if (session === null) return;
    setLoading(true);
    setError(null);
    try {
      await cancelClientTransfer(session, transferId);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Annulation impossible.");
    } finally {
      setLoading(false);
    }
  };

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const [nextTransfers, nextReceipts] = await Promise.all([
        getClientTransfers(session),
        getClientTransferReceipts(session),
      ]);
      setTransfers(nextTransfers);
      setReceipts(nextReceipts);
    } catch (caught) {
      setTransfers(null);
      setReceipts(null);
      setError(caught instanceof Error ? caught.message : "Transferts impossibles à charger.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, session]);

  const receiptsByTransferReference = useMemo(
    () => new Map(receipts?.map((receipt) => [receipt.transferReference, receipt])),
    [receipts],
  );

  useEffect(() => {
    void load();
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
      {selectedReceipt === null ? null : (
        <View style={styles.receiptCard}>
          <Text accessibilityRole="header" style={styles.heading}>
            Reçu de transfert
          </Text>
          <Text selectable style={styles.body}>
            Reçu : {selectedReceipt.reference}
          </Text>
          <Text selectable style={styles.body}>
            Transfert : {selectedReceipt.transferReference}
          </Text>
          <Text style={styles.body}>
            Montant : {formatMinorAmount(selectedReceipt.amount, selectedReceipt.currencyCode)}
          </Text>
          <Text style={styles.body}>
            Frais : {formatMinorAmount(selectedReceipt.feeAmount, selectedReceipt.currencyCode)}
          </Text>
          <Text style={styles.body}>
            Taxes : {formatMinorAmount(selectedReceipt.taxAmount, selectedReceipt.currencyCode)}
          </Text>
          <Text style={styles.body}>
            Total débité :{" "}
            {formatMinorAmount(selectedReceipt.totalAmount, selectedReceipt.currencyCode)}
          </Text>
          <Text style={styles.body}>
            Émis le {new Date(selectedReceipt.issuedAt).toLocaleString()}
          </Text>
          <Text selectable style={styles.body}>
            Vérification : {selectedReceipt.verificationPayload}
          </Text>
          {selectedReceipt.status === "ISSUED" ? (
            <OperationReceiptPdfButton
              key={selectedReceipt.id}
              session={session}
              kind="TRANSFER"
              receiptId={selectedReceipt.id}
            />
          ) : null}
          <ActionButton
            accessibilityHint="Ferme le détail du reçu"
            onPress={() => {
              setSelectedReceipt(null);
            }}
          >
            Fermer le reçu
          </ActionButton>
        </View>
      )}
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
              {receipt === undefined ? null : (
                <ActionButton
                  accessibilityHint="Affiche les détails officiels du reçu de transfert"
                  onPress={() => {
                    setSelectedReceipt(receipt);
                  }}
                >
                  Voir le reçu
                </ActionButton>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  notice: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  receiptCard: {
    backgroundColor: colors.surface,
    borderColor: colors.primary,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  label: { color: colors.textMuted, fontSize: typography.caption },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
});
