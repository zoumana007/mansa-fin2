import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  getClientTontinePayoutReceipt,
  type ClientTontineContributionScheduleItem,
  type ClientTontineReceipt,
  type ClientTontinePayout,
} from "../api/tontines";
import { randomUUID } from "expo-crypto";
import { formatMinorAmount } from "../api/wallet";
import {
  TontineButton,
  TontineHeader,
  TontineFact,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import { contributionAction, tontineDate, tontineLabel } from "../services/tontine-journey";
import {
  loadTontineContributionContext,
  prepareTontineContribution,
  confirmTontineContribution,
  confirmTontineDistribution,
  type TontineContributionContext,
} from "../services/tontine-financial-confirmation";

type FinancialRuntime = ClientRuntime & {
  session: ClientSession;
  reference: string;
  onBack: () => void;
};

export function TontineContributionScreen({
  session,
  connectionState,
  reference,
  onBack,
  initial,
  currencyCode,
}: FinancialRuntime & {
  initial: ClientTontineContributionScheduleItem;
  currencyCode: string;
}) {
  const [context, setContext] = useState<TontineContributionContext | null>(null);
  const record = context?.record ?? initial;
  const quote = context?.quote ?? null;
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const key = useRef<string | null>(null);
  const online = connectionState === "online";
  const action = useTontineAction(
    `${session.apiBaseUrl}:${session.accessToken}:${session.payerWalletId}:${reference}:${initial.publicReference}`,
    online,
  );
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    setLoading(true);
    setError("");
    void loadTontineContributionContext(session, reference, initial.publicReference)
      .then((value) => {
        if (!cancelled) setContext(value);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Impossible de vérifier cette cotisation et son tarif. Actualisez avant de continuer.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, initial.publicReference, online, revision]);
  const mode = contributionAction(
    record.status,
    context?.group.status ?? "UNKNOWN",
    online && !loading && error === "",
  );
  const money = (amount: string) =>
    formatMinorAmount(amount, context?.group.currencyCode ?? currencyCode);
  const prepare = () => {
    if (mode !== "quote" || quote === null || context === null) return;
    key.current ??= `tontine-mobile-${randomUUID()}`;
    const idempotencyKey = key.current;
    void action.run(
      () => prepareTontineContribution(session, reference, context, idempotencyKey),
      setContext,
      "Tarif préparé. Vérifiez le total ci-dessous, puis confirmez le débit.",
    );
  };
  return (
    <View style={styles.screen}>
      <TontineHeader
        title={`Cotisation · tour ${String(record.round.roundNumber)}`}
        onBack={onBack}
        onRefresh={() => {
          setRevision((value) => value + 1);
        }}
        disabled={!online || action.busy || loading}
      />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.amount}>{money(quote?.totalAmount ?? record.amountDue)}</Text>
        <Text style={styles.subtitle}>
          {tontineLabel(record.status)} · Échéance du {tontineDate(record.dueAt)}
        </Text>
        <TontineFact
          label="Cotisation affectée à la tontine"
          value={money(quote?.amountBase ?? record.amountBase)}
        />
        <TontineFact label="Frais" value={money(quote?.feeAmount ?? record.feeAmount)} />
        <TontineFact label="Taxes" value={money(quote?.taxAmount ?? record.taxAmount)} />
        <TontineFact
          label="Total à débiter"
          value={money(quote?.totalAmount ?? record.amountDue)}
        />
        <Text style={styles.subtitle}>
          {record.sourceWalletId === null || record.sourceWalletId === session.payerWalletId
            ? "Depuis votre wallet Mansa."
            : "Depuis le wallet choisi lors de la préparation. Le compte source ne sera pas modifié."}
        </Text>
        {loading ? (
          <ActivityIndicator
            accessibilityLabel="Vérification de la cotisation"
            color={tontineColors.accent}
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
        {!online ? (
          <Text style={styles.subtitle}>
            Reconnectez-vous pour préparer ou confirmer cette cotisation.
          </Text>
        ) : null}
        {mode === "quote" ? (
          <>
            <Text style={styles.subtitle}>
              La préparation ne débite pas votre wallet. Le tarif final sera affiché avant
              confirmation.
            </Text>
            <TontineButton disabled={action.busy || quote === null} onPress={prepare}>
              Préparer la cotisation
            </TontineButton>
          </>
        ) : mode === "settle" ? (
          <>
            <Text style={styles.subtitle}>
              En confirmant, vous autorisez le débit du total affiché. Les frais sont ceux de la
              préparation enregistrée.
            </Text>
            <TontineButton
              disabled={action.busy || record.sourceWalletId === null}
              onPress={() => {
                void action.run(
                  async () => {
                    if (context === null) throw new Error("Cotisation à actualiser");
                    return confirmTontineContribution(session, reference, context);
                  },
                  (result) => {
                    setContext((previous) =>
                      previous === null
                        ? null
                        : {
                            ...previous,
                            record: {
                              ...previous.record,
                              status: result.status,
                              confirmedAt: result.confirmedAt,
                            },
                          },
                    );
                  },
                  "Cotisation confirmée par le serveur.",
                );
              }}
            >
              Confirmer le débit
            </TontineButton>
          </>
        ) : null}
        {record.confirmedAt === null ? null : (
          <TontineFact label="Confirmée le" value={tontineDate(record.confirmedAt)} />
        )}
        {record.status === "CONFIRMED" && record.confirmedAt !== null ? (
          <TontineButton
            disabled={!online || loading || error !== "" || action.busy}
            onPress={() => {
              void action.run(
                async (isCurrent) => {
                  const { downloadAndShareTontineContributionReceiptPdf } =
                    await import("../services/tontine-receipt-pdf");
                  return downloadAndShareTontineContributionReceiptPdf(
                    session,
                    record.publicReference,
                    isCurrent,
                  );
                },
                () => undefined,
                "Reçu PDF téléchargé. Vous pouvez l’enregistrer ou le partager depuis votre téléphone.",
              );
            }}
          >
            Télécharger mon reçu de cotisation
          </TontineButton>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function TontineReceiptScreen({
  session,
  connectionState,
  reference,
  onBack,
  roundNumber,
}: FinancialRuntime & { roundNumber: number }) {
  const [receipt, setReceipt] = useState<ClientTontineReceipt | null>(null);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const online = connectionState === "online";
  const action = useTontineAction(
    `${session.apiBaseUrl}:${session.accessToken}:${session.payerWalletId}:${reference}:receipt:${String(roundNumber)}`,
    online,
  );
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    setReceipt(null);
    setError("");
    void getClientTontinePayoutReceipt(session, reference, roundNumber)
      .then((value) => {
        if (!cancelled) setReceipt(value);
      })
      .catch(() => {
        if (!cancelled)
          setError(
            "Impossible d’ouvrir un reçu pour votre compte sur ce tour. Vérifiez votre connexion ou réessayez plus tard.",
          );
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, roundNumber, online, revision]);
  return (
    <View style={styles.screen}>
      <TontineHeader
        title="Mon reçu"
        onBack={onBack}
        onRefresh={() => {
          setRevision((value) => value + 1);
        }}
        disabled={!online || action.busy}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {!online ? (
          <Text style={styles.subtitle}>
            Reconnectez-vous pour consulter ou télécharger votre reçu.
          </Text>
        ) : receipt === null && error === "" ? (
          <ActivityIndicator
            accessibilityLabel="Chargement du reçu personnel"
            color={tontineColors.accent}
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
        {receipt === null ? null : (
          <>
            <Text style={styles.amount}>
              {formatMinorAmount(
                receipt.sourceSnapshot.amountReceived,
                receipt.currencyCode,
                receipt.sourceSnapshot.amountReceivedFractionalAtoms,
              )}
            </Text>
            <Text style={styles.subtitle}>
              Reçu sur votre wallet · {tontineDate(receipt.sourceSnapshot.paidAt)}
            </Text>
            <TontineFact label="Référence" value={receipt.publicReference} />
            <TontineFact label="Tour" value={String(receipt.sourceSnapshot.roundNumber)} />
            <TontineFact
              label="Votre part"
              value={`${String(receipt.sourceSnapshot.allocationBps / 100).replace(".", ",")} %`}
            />
            <TontineFact
              label="Brut du tour"
              value={formatMinorAmount(receipt.sourceSnapshot.grossAmount, receipt.currencyCode)}
            />
            <TontineFact
              label="Frais du tour"
              value={formatMinorAmount(receipt.sourceSnapshot.feeAmount, receipt.currencyCode)}
            />
            <TontineFact
              label="Taxes du tour"
              value={formatMinorAmount(receipt.sourceSnapshot.taxAmount, receipt.currencyCode)}
            />
            <Text style={styles.subtitle}>
              Frais et taxes concernent le tour complet. Ce reçu est personnel et ne constitue pas
              une facture fiscale.
            </Text>
            <TontineButton
              disabled={!online || action.busy}
              onPress={() => {
                void action.run(
                  async (isCurrent) => {
                    const { downloadAndShareTontineReceiptPdf } =
                      await import("../services/tontine-receipt-pdf");
                    return downloadAndShareTontineReceiptPdf(
                      session,
                      reference,
                      roundNumber,
                      isCurrent,
                    );
                  },
                  () => undefined,
                  "PDF téléchargé. Vous pouvez l’enregistrer ou le partager depuis le menu de votre téléphone.",
                );
              }}
            >
              Télécharger le reçu PDF
            </TontineButton>
          </>
        )}
      </ScrollView>
    </View>
  );
}

export function TontineDistributionScreen({
  session,
  connectionState,
  reference,
  onBack,
  payout,
  currencyCode,
  onPaid,
}: FinancialRuntime & { payout: ClientTontinePayout; currencyCode: string; onPaid: () => void }) {
  const [paid, setPaid] = useState(false);
  const online = connectionState === "online";
  const action = useTontineAction(
    `${session.apiBaseUrl}:${session.accessToken}:${session.payerWalletId}:${payout.publicReference}`,
    online,
  );
  return (
    <View style={styles.screen}>
      <TontineHeader title="Confirmer le versement" onBack={onBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.amount}>{formatMinorAmount(payout.amounts.net, currencyCode)}</Text>
        <Text style={styles.subtitle}>Net à répartir · tour {String(payout.roundNumber)}</Text>
        <TontineFact
          label="Brut collecté"
          value={formatMinorAmount(payout.amounts.gross, currencyCode)}
        />
        <TontineFact label="Frais" value={formatMinorAmount(payout.amounts.fee, currencyCode)} />
        <TontineFact label="Taxes" value={formatMinorAmount(payout.amounts.tax, currencyCode)} />
        {payout.amounts.allocations.map((allocation, index) => (
          <TontineFact
            key={allocation.memberId}
            label={`Part du bénéficiaire ${String(index + 1)} · ${String(allocation.allocationBps / 100)} %`}
            value={formatMinorAmount(allocation.amount, currencyCode, allocation.fractionalAtoms)}
          />
        ))}
        <Text style={styles.subtitle}>
          Deux contrôles internes ont approuvé cette préparation. Le serveur revérifiera les
          conditions avant tout crédit.
        </Text>
        {action.error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            {action.error}
          </Text>
        ) : null}
        {action.notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.notice}>
            {action.notice}
          </Text>
        ) : null}
        <TontineButton
          disabled={!online || action.busy || paid || payout.status !== "APPROVED"}
          onPress={() => {
            void action.run(
              async () => {
                return confirmTontineDistribution(session, reference, payout, currencyCode);
              },
              () => {
                setPaid(true);
                onPaid();
              },
              "Versement confirmé par le serveur.",
            );
          }}
        >
          Confirmer le versement
        </TontineButton>
      </ScrollView>
    </View>
  );
}
