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
import { MansaIcon } from "./MansaIcon";
import { colors, spacing, typography } from "../theme/tokens";

const dateTime = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" });
type Props = ClientRuntime & {
  focusReference: string | null;
  onOpenRequest: (reference: string) => void;
  amountsVisible: boolean;
};

export function useExpenseActivity(
  { session, connectionState }: ClientRuntime,
  focusReference: string | null,
  enabled = true,
) {
  const [rows, setRows] = useState<ExpenseActivityRow[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const revision = useRef(0);
  const load = useCallback(async () => {
    if (!enabled || session === null || connectionState !== "online") return;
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
  }, [session, connectionState, focusReference, enabled]);
  useEffect(() => {
    if (!enabled) return;
    void load();
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active") void load();
    });
    return () => {
      listener.remove();
      revision.current++;
    };
  }, [load, enabled]);
  return { rows, state, load };
}

export function ExpenseActivityCard({
  row,
  onOpenRequest,
  amountsVisible,
}: {
  row: ExpenseActivityRow;
  onOpenRequest: (reference: string) => void;
  amountsVisible: boolean;
}) {
  const requestReference = row.requestReference;
  return (
    <GlassPanel>
      <Text style={styles.title}>
        {amountsVisible ? formatMinorAmount(row.amount, row.currencyCode) : "Montant masqué"}
      </Text>
      <Text style={styles.copy}>
        Dépense partagée · {row.perspective === "RECEIVED" ? "Votre part" : "Part attribuée"}
      </Text>
      <View style={styles.statusRow}>
        {row.status === "DECLINED" ? (
          <View
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={styles.refusedIcon}
          >
            <MansaIcon name="close" color={colors.danger} size={13} />
          </View>
        ) : null}
        <Text style={[styles.status, row.status === "PAID" ? styles.paid : null]}>
          {expenseActivityStatusLabel(row.status)}
        </Text>
      </View>
      <Text style={styles.copy}>Mis à jour le {dateTime.format(new Date(row.updatedAt))}</Text>
      {row.expiresAt === null ? null : (
        <Text style={styles.copy}>Échéance : {dateTime.format(new Date(row.expiresAt))}</Text>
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
}

export function ExpenseActivityPanel({
  session,
  connectionState,
  focusReference,
  onOpenRequest,
  amountsVisible,
}: Props) {
  const { rows, state, load } = useExpenseActivity({ session, connectionState }, focusReference);
  if (connectionState !== "online" || session === null) return null;
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>
        Suivi de cette dépense partagée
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
      ) : rows.length === 0 ? (
        <ContentState
          state="empty"
          message="Aucune part de cette dépense n’est accessible à ce compte."
        />
      ) : (
        rows.map((row) => (
          <ExpenseActivityCard
            key={row.id}
            row={row}
            amountsVisible={amountsVisible}
            onOpenRequest={onOpenRequest}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  title: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  copy: { color: colors.textMuted, fontSize: typography.body },
  statusRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  status: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  paid: { color: colors.success },
  refusedIcon: {
    alignItems: "center",
    justifyContent: "center",
    height: 23,
    width: 23,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.danger,
  },
});
