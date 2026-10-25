import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { ClientSession } from "../api/client-session";
import {
  listClientSavingsRules,
  listClientSavingsVaultParticipants,
  type ClientSavingsVault,
  type ClientSavingsRule,
  type ClientSavingsVaultParticipant,
} from "../api/savings";
import { formatMinorAmount } from "../api/wallet";
import { FinanceActionSheet } from "./FinanceActionSheet";
import { ContentState } from "./ContentState";
import { ActionButton } from "./ActionButton";
import { colors, spacing, typography } from "../theme/tokens";

export function SavingsVaultDetailsSheet({
  session,
  vault,
  onClose,
}: {
  session: ClientSession;
  vault: ClientSavingsVault;
  onClose: () => void;
}) {
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<{
    rules: ClientSavingsRule[];
    participants: ClientSavingsVaultParticipant[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    setData(null);
    setError(null);
    void Promise.all([
      listClientSavingsRules(session, vault.id),
      listClientSavingsVaultParticipants(session, vault.id),
    ])
      .then(([rules, participants]) => {
        if (active) setData({ rules, participants });
      })
      .catch(() => {
        if (active)
          setError("Impossible de charger les participants et programmations. Réessayez.");
      });
    return () => {
      active = false;
    };
  }, [session, vault.id, reload]);
  return (
    <FinanceActionSheet visible title={vault.title} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.content}>
        {error !== null ? (
          <>
            <ContentState message={error} state="error" />
            <ActionButton
              accessibilityHint="Réessaie de charger les détails de ce coffre"
              onPress={() => {
                setReload((value) => value + 1);
              }}
              variant="secondary"
            >
              Réessayer
            </ActionButton>
          </>
        ) : data === null ? (
          <ContentState message="Chargement des participants et programmations…" state="loading" />
        ) : (
          <>
            <Text accessibilityRole="header" style={styles.heading}>
              Participants
            </Text>
            {data.participants.length === 0 ? (
              <Text style={styles.text}>Aucun participant ajouté.</Text>
            ) : (
              data.participants.map((p) => (
                <View key={p.id}>
                  <Text selectable style={styles.text}>
                    {p.userId}
                  </Text>
                  <Text style={styles.text}>
                    {p.role === "CONTRIBUTOR" ? "Contributeur" : "Lecteur"}
                  </Text>
                </View>
              ))
            )}
            <Text accessibilityRole="header" style={styles.heading}>
              Programmations
            </Text>
            {data.rules.length === 0 ? (
              <Text style={styles.text}>Aucune programmation.</Text>
            ) : (
              data.rules.map((rule) => (
                <View key={rule.id}>
                  <Text style={styles.text}>
                    {formatMinorAmount(rule.amount, vault.wallet.currencyCode)} ·{" "}
                    {rule.frequency === "WEEKLY"
                      ? "Chaque semaine"
                      : rule.frequency === "MONTHLY"
                        ? "Chaque mois"
                        : `Tous les ${String(rule.intervalDays)} jours`}
                  </Text>
                  <Text style={styles.text}>
                    {rule.status === "ACTIVE"
                      ? "Active"
                      : rule.status === "PAUSED"
                        ? "En pause"
                        : "Terminée"}{" "}
                    ·{" "}
                    {new Intl.DateTimeFormat("fr-FR", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    }).format(new Date(rule.nextExecutionAt))}
                  </Text>
                </View>
              ))
            )}
          </>
        )}
      </ScrollView>
    </FinanceActionSheet>
  );
}
const styles = StyleSheet.create({
  content: { gap: spacing.md, paddingBottom: spacing.lg },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  text: { color: colors.textMuted, fontSize: typography.body },
});
