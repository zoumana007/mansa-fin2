import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import type { ClientSession, ClientRuntime } from "../api/client-session";
import { getClientTontineRefunds, getClientTontineRefundReceipt } from "../api/tontines";
import type {
  ClientTontineRefund,
  ClientTontineRefundReceipt,
} from "../api/tontine-refund-receipt";
import { formatMinorAmount } from "../api/wallet";
import {
  TontineHeader,
  TontineButton,
  TontineFact,
  tontineStyles as styles,
  tontineColors,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import { tontineDate } from "../services/tontine-journey";

export function TontineRefundReceiptsScreen({
  session,
  connectionState,
  reference,
  onBack,
}: ClientRuntime & { session: ClientSession; reference: string; onBack: () => void }) {
  const [rows, setRows] = useState<ClientTontineRefund[]>([]);
  const [receipt, setReceipt] = useState<ClientTontineRefundReceipt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const online = connectionState === "online";
  const action = useTontineAction(
    `${session.apiBaseUrl}:${session.accessToken}:${session.payerWalletId}:${reference}:${receipt?.publicReference ?? ""}`,
    online,
  );
  useEffect(() => {
    let cancelled = false;
    setReceipt(null);
    setRows([]);
    setError("");
    if (!online) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void getClientTontineRefunds(session, reference)
      .then((value) => {
        if (!cancelled) setRows(value);
      })
      .catch(() => {
        if (!cancelled)
          setError("Impossible de vérifier vos remboursements. Actualisez pour réessayer.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, online, revision]);
  return (
    <View style={styles.screen}>
      <TontineHeader
        title={receipt === null ? "Mes remboursements" : "Mon reçu"}
        onBack={
          receipt === null
            ? onBack
            : () => {
                setReceipt(null);
              }
        }
        onRefresh={() => {
          setRevision((value) => value + 1);
        }}
        disabled={!online || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {!online ? (
          <Text style={styles.subtitle}>
            Reconnectez-vous pour vérifier et télécharger vos reçus.
          </Text>
        ) : null}
        {loading ? (
          <ActivityIndicator
            color={tontineColors.accent}
            accessibilityLabel="Chargement des remboursements"
          />
        ) : null}
        {error || action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {error || action.error}
          </Text>
        ) : null}
        {action.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {action.notice}
          </Text>
        ) : null}
        {receipt ? (
          <>
            <Text style={styles.amount}>
              {formatMinorAmount(receipt.sourceSnapshot.amountReceived, receipt.currencyCode)}
            </Text>
            <Text style={styles.subtitle}>
              Principal crédité · {tontineDate(receipt.sourceSnapshot.paidAt)}
            </Text>
            <TontineFact label="Référence du reçu" value={receipt.publicReference} />
            <TontineFact
              label="Tour d’origine"
              value={String(receipt.sourceSnapshot.roundNumber)}
            />
            <TontineFact label="Cotisation" value={receipt.sourceSnapshot.contributionReference} />
            <TontineFact label="Wallet crédité" value={receipt.sourceSnapshot.walletReference} />
            <Text style={styles.subtitle}>
              Les frais et taxes ne sont pas remboursés. Ce reçu personnel n’est pas une facture
              fiscale.
            </Text>
            <TontineButton
              disabled={!online || action.busy}
              onPress={() => {
                void action.run(
                  async (isCurrent) => {
                    const { downloadAndShareTontineRefundReceiptPdf } =
                      await import("../services/tontine-receipt-pdf");
                    return downloadAndShareTontineRefundReceiptPdf(
                      session,
                      reference,
                      receipt.sourceSnapshot.refundReference,
                      isCurrent,
                    );
                  },
                  () => undefined,
                  "PDF téléchargé. Vous pouvez l’enregistrer ou le partager depuis votre téléphone.",
                );
              }}
            >
              Télécharger le reçu PDF
            </TontineButton>
          </>
        ) : !loading && error === "" && online ? (
          rows.length === 0 ? (
            <Text style={styles.subtitle}>Aucun remboursement crédité.</Text>
          ) : (
            rows.map((row) => (
              <View key={row.publicReference} style={styles.row}>
                <Text style={styles.heading}>
                  {formatMinorAmount(row.amount, row.currencyCode)}
                </Text>
                <Text style={styles.subtitle}>Crédité le {tontineDate(row.paidAt)}</Text>
                <TontineButton
                  disabled={action.busy}
                  onPress={() => {
                    void action.run(
                      () => getClientTontineRefundReceipt(session, reference, row),
                      setReceipt,
                      "Reçu vérifié.",
                    );
                  }}
                >
                  Consulter mon reçu
                </TontineButton>
              </View>
            ))
          )
        ) : null}
      </ScrollView>
    </View>
  );
}
