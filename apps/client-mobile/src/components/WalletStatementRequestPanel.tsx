import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientSession } from "../api/client-session";
import {
  validateWalletStatementPeriod,
  type RequestedWalletStatement,
} from "../api/wallet-statements";
import { statementCalendarDay } from "../api/wallet-statement-calendar";
import { createPrivateWalletStatementRequest } from "../services/wallet-statement-request";
import { downloadAndShareWalletStatementPdf } from "../services/wallet-statement-pdf";
import { downloadAndShareWalletStatementCsv } from "../services/wallet-statement-csv";
import { colors, spacing, typography } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { ContentState } from "./ContentState";
import { DateField } from "./DateField";

type Flow = Awaited<ReturnType<typeof createPrivateWalletStatementRequest>>;
interface Period {
  periodStart: string;
  periodEnd: string;
}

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
  const [error, setError] = useState<string | null>(null);
  const epoch = useRef(0);
  const operation = useRef(false);
  useEffect(() => {
    const current = ++epoch.current;
    setFlow(null);
    setPeriod(null);
    setConfirmed(null);
    setError(null);
    setStart("");
    setEnd("");
    setBusy(false);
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
    };
  }, [session]);

  const run = async (action: "submit" | "download" | "csv" | "new") => {
    if (flow === null || operation.current) return;
    operation.current = true;
    const current = epoch.current;
    setBusy(true);
    setError(null);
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
      }
    }
  };

  return (
    <GlassPanel style={styles.panel}>
      <Text accessibilityRole="header" style={styles.title}>
        Créer un relevé
      </Text>
      <Text style={styles.notice}>
        Compte principal · copie privée non signée et non archivée. Période en UTC, date de fin
        exclue ; 366 jours maximum.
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
        <ActionButton
          accessibilityHint="Crée ou reprend la même demande de copie privée pour la période choisie"
          disabled={flow === null || busy || (period === null && (!start || !end))}
          onPress={() => void run("submit")}
        >
          {busy
            ? "Confirmation…"
            : period === null
              ? "Créer la copie privée"
              : "Reprendre la demande"}
        </ActionButton>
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
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  fields: { gap: spacing.sm },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  notice: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
});
