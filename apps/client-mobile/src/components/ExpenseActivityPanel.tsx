import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  expenseActivityStatusLabel,
  listExpenseActivity,
  type ExpenseActivityRow,
} from "../api/expense-activity";
import { formatMinorAmount } from "../api/wallet";
import { ActionButton } from "./ActionButton";
import { ContentState } from "./ContentState";
import { colors, spacing, typography } from "../theme/tokens";

const dateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
type Props = ClientRuntime & {
  focusReference: string | null;
  onOpenRequest: (reference: string) => void;
  amountsVisible: boolean;
};

export function ExpenseActivityPanel({
  session,
  connectionState,
  focusReference,
  onOpenRequest,
  amountsVisible,
}: Props) {
  const [rows, setRows] = useState<ExpenseActivityRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [showAll, setShowAll] = useState(false);
  const revision = useRef(0);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = ++revision.current;
    setState("loading");
    try {
      const entries = await listExpenseActivity(session, focusReference);
      if (revision.current !== current) return;
      setRows(entries);
      setState("ready");
    } catch {
      if (revision.current === current) {
        setRows([]);
        setState("error");
      }
    }
  }, [session, connectionState, focusReference]);
  useEffect(() => {
    void load();
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active") void load();
    });
    return () => {
      listener.remove();
      revision.current++;
    };
  }, [load]);
  if (connectionState !== "online" || session === null) return null;
  if (state === "ready" && rows.length === 0 && focusReference === null) return null;
  const visible = showAll || focusReference !== null ? rows : rows.slice(0, 5);
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>
        {focusReference === null ? "Dépenses partagées" : "Suivi de cette dépense partagée"}
      </Text>
      {state === "loading" ? (
        <ContentState state="loading" message="Actualisation des parts…" />
      ) : state === "error" ? (
        <>
          <ContentState state="error" message="Les parts ne sont pas disponibles pour le moment." />
          <ActionButton
            accessibilityHint="Recharge les parts depuis Mansa"
            variant="secondary"
            onPress={() => void load()}
          >
            Réessayer
          </ActionButton>
        </>
      ) : visible.length === 0 ? (
        <ContentState
          state="empty"
          message="Aucune part de cette dépense n’est accessible à ce compte."
        />
      ) : (
        visible.map((row) => {
          const requestReference = row.requestReference;
          return (
            <GlassPanel key={row.id}>
              <Text style={styles.title}>
                {amountsVisible
                  ? formatMinorAmount(row.amount, row.currencyCode)
                  : "Montant masqué"}
              </Text>
              <Text style={styles.copy}>
                {row.perspective === "RECEIVED" ? "Votre part" : "Part attribuée"} ·{" "}
                {expenseActivityStatusLabel(row.status)}
              </Text>
              <Text style={styles.copy}>
                Mis à jour le {dateTime.format(new Date(row.updatedAt))}
              </Text>
              {row.expiresAt === null ? null : (
                <Text style={styles.copy}>
                  Échéance : {dateTime.format(new Date(row.expiresAt))}
                </Text>
              )}
              {requestReference === undefined ? null : (
                <ActionButton
                  accessibilityHint="Ouvre la demande sans effectuer de paiement"
                  onPress={() => {
                    onOpenRequest(requestReference);
                  }}
                >
                  Examiner ma part
                </ActionButton>
              )}
            </GlassPanel>
          );
        })
      )}
      {focusReference === null && rows.length > 5 && state === "ready" ? (
        <ActionButton
          accessibilityHint="Affiche ou réduit la liste des parts"
          variant="secondary"
          onPress={() => {
            setShowAll((current) => !current);
          }}
        >
          {showAll ? "Afficher moins de parts" : "Afficher toutes les parts"}
        </ActionButton>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  title: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  copy: { color: colors.textMuted, fontSize: typography.body },
});
