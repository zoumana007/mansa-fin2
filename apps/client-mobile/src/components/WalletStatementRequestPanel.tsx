import { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientSession } from "../api/client-session";
import {
  validateWalletStatementPeriod,
  type RequestedWalletStatement,
  type WalletStatementPeriod,
} from "../api/wallet-statements";
import { statementCalendarDay } from "../api/wallet-statement-calendar";
import { createPrivateWalletStatementRequest } from "../services/wallet-statement-request";
import { downloadAndShareWalletStatementPdf } from "../services/wallet-statement-pdf";
import { downloadAndShareWalletStatementCsv } from "../services/wallet-statement-csv";
import { colors, spacing, typography } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { ContentState } from "./ContentState";
import { DateField } from "./DateField";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { createStatementAbandonmentPrompt } from "../utils/statement-abandonment-prompt";

type Flow = Awaited<ReturnType<typeof createPrivateWalletStatementRequest>>;
type Period = WalletStatementPeriod;

export function WalletStatementRequestPanel({
  session,
  onConfirmed,
}: {
  session: ClientSession;
  onConfirmed: (result: RequestedWalletStatement) => Promise<void>;
}) {
  const [flow, setFlow] = useState<Flow | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [period, setPeriod] = useState<Period | null>(null);
  const [confirmed, setConfirmed] = useState<RequestedWalletStatement | null>(null);
  const [busy, setBusy] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmingAbandonment, setConfirmingAbandonment] = useState(false);
  const [recoveryAction, setRecoveryAction] = useState<"retry" | "abandon" | null>(null);
  const [confirmationGate] = useState(createDocumentRequestGate);
  const confirmationOpen = useRef(false);
  const epoch = useRef(0);
  const operation = useRef(false);
  useEffect(() => {
    const current = ++epoch.current;
    setFlow(null);
    setPeriod(null);
    setConfirmed(null);
    setError(null);
    setNotice(null);
    setConfirmingAbandonment(false);
    setRecoveryAction(null);
    confirmationOpen.current = false;
    confirmationGate.invalidate();
    setStart("");
    setEnd("");
    setBusy(false);
    setArchiving(false);
    operation.current = false;
    void (async () => {
      try {
        const next = await createPrivateWalletStatementRequest(session);
        const saved = await next.restore();
        if (epoch.current !== current) return;
        setFlow(next);
        setPeriod(saved?.period ?? null);
        setConfirmed(saved?.confirmed ?? null);
      } catch {
        if (epoch.current === current)
          setError(
            "Impossible de récupérer votre demande sécurisée. Réouvrez Mes documents pour réessayer.",
          );
      }
    })();
    return () => {
      epoch.current++;
      confirmationGate.invalidate();
      confirmationOpen.current = false;
    };
  }, [session, confirmationGate]);

  const run = async (
    action: "submit" | "retry" | "abandon" | "download" | "csv" | "archive" | "new",
  ) => {
    if (flow === null || operation.current || confirmationOpen.current) return;
    operation.current = true;
    const current = epoch.current;
    setBusy(true);
    setArchiving(action === "archive");
    setRecoveryAction(action === "retry" || action === "abandon" ? action : null);
    setError(null);
    setNotice(null);
    try {
      if (action === "submit") {
        const requested = period ?? {
          periodStart: statementCalendarDay(start),
          periodEnd: statementCalendarDay(end),
        };
        validateWalletStatementPeriod(requested);
        // Freeze the exact interval before an uncertain network response.
        setPeriod(requested);
        const result = await flow.submit(requested);
        if (epoch.current === current) {
          setConfirmed(result);
          await onConfirmed(result);
        }
      } else if (action === "retry") {
        const result = await flow.reconcile();
        if (epoch.current !== current) return;
        if (result === null) {
          setPeriod(null);
          setNotice(
            "Aucune demande enregistrée. Vous pouvez choisir une période et créer une copie privée.",
          );
        } else {
          setConfirmed(result);
          await onConfirmed(result);
        }
      } else if (action === "abandon") {
        const result = await flow.abandon();
        if (epoch.current !== current) return;
        if (result?.outcome === "CREATED") {
          setConfirmed(result.statement);
          setNotice("Votre relevé avait déjà été créé. Il est conservé dans vos documents.");
          await onConfirmed(result.statement);
        } else {
          setPeriod(null);
          setConfirmed(null);
          setStart("");
          setEnd("");
          setNotice(
            result === null
              ? "Aucune demande en attente."
              : "Demande abandonnée. Aucun relevé ne sera créé avec cette demande.",
          );
        }
      } else if (action === "archive" && confirmed !== null) {
        const result = await flow.archive(confirmed.publicReference);
        if (epoch.current === current) {
          setConfirmed(result);
          await onConfirmed(result);
        }
      } else if (action === "download" && confirmed !== null) {
        await downloadAndShareWalletStatementPdf(session, confirmed.publicReference);
      } else if (action === "csv" && confirmed !== null) {
        await downloadAndShareWalletStatementCsv(session, confirmed.publicReference);
      } else if (action === "new" && confirmed !== null) {
        await flow.acknowledge(confirmed.publicReference);
        if (epoch.current === current) {
          setPeriod(null);
          setConfirmed(null);
          setStart("");
          setEnd("");
        }
      }
    } catch (caught) {
      if (epoch.current === current)
        setError(
          caught instanceof Error ? caught.message : "La demande n’a pas pu être confirmée.",
        );
    } finally {
      if (epoch.current === current) {
        operation.current = false;
        setBusy(false);
        setArchiving(false);
        setRecoveryAction(null);
      }
    }
  };

  const requestAbandonment = () => {
    if (
      flow === null ||
      period === null ||
      confirmed !== null ||
      operation.current ||
      confirmationOpen.current
    )
      return;
    confirmationOpen.current = true;
    setConfirmingAbandonment(true);
    const isCurrent = confirmationGate.begin("abandon");
    const current = epoch.current;
    const prompt = createStatementAbandonmentPrompt({
      isCurrent: () => isCurrent() && epoch.current === current,
      onClose: () => {
        confirmationGate.invalidate("abandon");
        confirmationOpen.current = false;
        setConfirmingAbandonment(false);
      },
      onAccept: () => {
        void run("abandon");
      },
    });
    try {
      Alert.alert(
        "Abandonner cette demande ?",
        "Si le relevé a déjà été créé, il sera conservé. Sinon, cette demande sera définitivement abandonnée. Aucun mouvement d’argent n’est annulé.",
        [
          {
            text: "Conserver la demande",
            style: "cancel",
            onPress: () => {
              prompt.cancel();
            },
          },
          {
            text: "Abandonner la demande",
            style: "destructive",
            onPress: () => {
              prompt.accept();
            },
          },
        ],
        {
          cancelable: true,
          onDismiss: () => {
            prompt.cancel();
          },
        },
      );
    } catch {
      if (prompt.cancel())
        setError("La confirmation n’a pas pu s’ouvrir. La demande est conservée.");
    }
  };

  return (
    <GlassPanel style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        Créer un relevé
      </Text>
      <Text style={styles.notice}>
        Compte principal · copie privée non signée. Période en UTC, date de fin exclue ; 366 jours
        maximum.
      </Text>
      {period === null ? (
        <View style={styles.fields}>
          <DateField accessibilityLabel="Date de début (UTC)" onChange={setStart} value={start} />
          <DateField accessibilityLabel="Date de fin exclue (UTC)" onChange={setEnd} value={end} />
        </View>
      ) : (
        <Text style={styles.notice}>
          {period.periodStart} → {period.periodEnd}
        </Text>
      )}
      {confirmed === null ? (
        <>
          <ActionButton
            accessibilityHint="Crée ou reprend la même demande de copie privée pour la période choisie"
            disabled={
              flow === null ||
              busy ||
              confirmingAbandonment ||
              (period === null && (!start || !end))
            }
            onPress={() => void run(period === null ? "submit" : "retry")}
          >
            {busy
              ? recoveryAction === "abandon"
                ? "Abandon en cours…"
                : "Confirmation…"
              : period === null
                ? "Créer la copie privée"
                : "Réessayer"}
          </ActionButton>
          {period === null ? null : (
            <ActionButton
              accessibilityHint="Demande confirmation avant l’abandon définitif ; un relevé déjà créé sera conservé"
              disabled={flow === null || busy || confirmingAbandonment}
              onPress={requestAbandonment}
              variant="secondary"
            >
              Abandonner la demande
            </ActionButton>
          )}
        </>
      ) : (
        <>
          <Text style={styles.notice}>
            Copie privée créée. Ce document n’est pas une attestation officielle.
          </Text>
          <ActionButton
            accessibilityHint="Télécharge la copie privée puis ouvre le partage natif"
            disabled={busy}
            onPress={() => void run("download")}
          >
            Télécharger le PDF
          </ActionButton>
          <ActionButton
            accessibilityHint="Exporte le CSV comptable sans modifier les montants"
            disabled={busy}
            onPress={() => void run("csv")}
            variant="secondary"
          >
            Exporter le CSV
          </ActionButton>
          <ActionButton
            accessibilityHint="Archive ou vérifie la même copie privée sans créer un nouveau relevé"
            disabled={busy}
            onPress={() => void run("archive")}
            variant="secondary"
          >
            {archiving
              ? "Archivage…"
              : confirmed.artifactArchived
                ? "Vérifier l’archive privée"
                : "Archiver la copie privée"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Clôt la demande confirmée pour choisir une nouvelle période"
            disabled={busy}
            onPress={() => void run("new")}
            variant="secondary"
          >
            Nouvelle demande
          </ActionButton>
        </>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {notice}
        </Text>
      )}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  fields: { gap: spacing.sm },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  notice: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
});
