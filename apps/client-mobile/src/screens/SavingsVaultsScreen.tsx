import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { DimensionValue } from "react-native";

import type { ClientRuntime } from "../api/client-session";
import {
  createClientSavingsVault,
  addClientSavingsVaultParticipant,
  createClientSavingsRule,
  fundClientSavingsVault,
  listClientSavingsVaults,
  requestClientSavingsVaultWithdrawal,
  updateClientSavingsVaultStatus,
  withdrawClientSavingsVault,
  type ClientSavingsVault,
} from "../api/savings";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import { majorAmountToMinor } from "../api/transfers";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { DateField } from "../components/DateField";
import { FinanceActionSheet } from "../components/FinanceActionSheet";
import { GlassPanel } from "@mansa/mobile-ui";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function SavingsVaultsScreen({ session, connectionState }: ClientRuntime) {
  const [vaults, setVaults] = useState<ClientSavingsVault[] | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [initialContribution, setInitialContribution] = useState("");
  const [movementAmounts, setMovementAmounts] = useState<Record<string, string>>({});
  const [participantIds, setParticipantIds] = useState<Record<string, string>>({});
  const [ruleAmounts, setRuleAmounts] = useState<Record<string, string>>({});
  const [ruleDates, setRuleDates] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    try {
      setVaults(await listClientSavingsVaults(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Coffres indisponibles.");
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (session === null || title.trim() === "" || category.trim() === "") {
      setError("Renseignez un nom, une catégorie et des montants valides.");
      return;
    }
    setSubmitting(true);
    try {
      const wallet = await getWalletContext(session);
      const targetMinor =
        targetAmount.trim() === "" ? null : majorAmountToMinor(targetAmount, wallet.currencyCode);
      const initialMinor =
        initialContribution.trim() === ""
          ? null
          : majorAmountToMinor(initialContribution, wallet.currencyCode);
      if (
        (targetAmount.trim() !== "" && targetMinor === null) ||
        (initialContribution.trim() !== "" && initialMinor === null)
      ) {
        setError("Saisissez des montants valides dans la devise de votre wallet.");
        return;
      }
      await createClientSavingsVault(session, {
        sourceWalletId: wallet.id,
        title: title.trim(),
        category: category.trim(),
        ...(targetMinor === null ? {} : { targetAmount: targetMinor }),
        ...(initialMinor === null ? {} : { initialContribution: initialMinor }),
        idempotencyKey: `mobile-vault-${String(Date.now())}-${Math.random().toString(36).slice(2, 10)}`,
      });
      setTitle("");
      setCategory("");
      setTargetAmount("");
      setInitialContribution("");
      setCreating(false);
      await load();
    } catch (caught) {
      setError(describeSavingsError(caught));
    } finally {
      setSubmitting(false);
    }
  };

  const move = async (vault: ClientSavingsVault, direction: "fund" | "withdraw") => {
    if (session === null) return;
    const amount = movementAmounts[vault.id] ?? "";
    const minor = majorAmountToMinor(amount, vault.wallet.currencyCode);
    if (minor === null) {
      setError("Renseignez un montant positif.");
      return;
    }
    setSubmitting(true);
    try {
      const wallet = await getWalletContext(session);
      const input = {
        walletId: wallet.id,
        amount: minor,
        idempotencyKey: `mobile-vault-${direction}-${String(Date.now())}-${Math.random().toString(36).slice(2, 10)}`,
      };
      if (direction === "fund") await fundClientSavingsVault(session, vault.id, input);
      else if (vault.withdrawalPolicy === "OWNER_APPROVAL")
        await requestClientSavingsVaultWithdrawal(session, vault.id, input);
      else await withdrawClientSavingsVault(session, vault.id, input);
      setMovementAmounts((current) => ({ ...current, [vault.id]: "" }));
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mouvement impossible.");
    } finally {
      setSubmitting(false);
    }
  };

  const createWeeklyRule = async (vault: ClientSavingsVault) => {
    if (session === null) return;
    const amount = ruleAmounts[vault.id] ?? "";
    const firstExecutionAt = ruleDates[vault.id] ?? "";
    const minor = majorAmountToMinor(amount, vault.wallet.currencyCode);
    if (minor === null || Number.isNaN(new Date(firstExecutionAt).getTime())) {
      setError("Indiquez un montant positif et une première date valide.");
      return;
    }
    setSubmitting(true);
    try {
      const wallet = await getWalletContext(session);
      await createClientSavingsRule(session, vault.id, {
        sourceWalletId: wallet.id,
        amount: minor,
        frequency: "WEEKLY",
        firstExecutionAt: new Date(firstExecutionAt).toISOString(),
        idempotencyKey: `mobile-vault-rule-${String(Date.now())}-${Math.random().toString(36).slice(2, 10)}`,
      });
      setRuleAmounts((current) => ({ ...current, [vault.id]: "" }));
      setRuleDates((current) => ({ ...current, [vault.id]: "" }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Règle automatique impossible.");
    } finally {
      setSubmitting(false);
    }
  };

  if (session === null)
    return <ContentState message="Connectez-vous pour gérer vos coffres." state="empty" />;
  if (connectionState !== "online")
    return <ContentState message="Les coffres nécessitent une connexion." state="empty" />;
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Coffres d’épargne</Text>
      <GlassPanel>
        <Text style={styles.subtitle}>
          Les fonds sont séparés dans un wallet d’épargne dédié. Aucun rendement n’est simulé.
        </Text>
      </GlassPanel>
      <View style={styles.hero}>
        <View>
          <Text style={styles.heroLabel}>Épargne organisée</Text>
          <Text style={styles.heroValue}>
            {vaults?.length ?? 0} coffre{(vaults?.length ?? 0) > 1 ? "s" : ""}
          </Text>
        </View>
        <ActionButton
          accessibilityHint="Ouvre la création d’un coffre"
          onPress={() => {
            setError(null);
            setCreating(true);
          }}
        >
          Nouveau coffre
        </ActionButton>
      </View>
      <FinanceActionSheet
        onClose={() => {
          setCreating(false);
        }}
        title="Nouveau coffre"
        visible={creating}
      >
        <ScrollView
          contentContainerStyle={styles.sheetContent}
          showsVerticalScrollIndicator={false}
        >
          {error === null ? null : <Text style={styles.error}>{error}</Text>}
          <TextInput
            accessibilityLabel="Nom du coffre"
            onChangeText={setTitle}
            placeholder="Ex. Urgence"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
          />
          <TextInput
            accessibilityLabel="Catégorie du coffre"
            onChangeText={setCategory}
            placeholder="Ex. urgence, voyage, études"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={category}
          />
          <TextInput
            accessibilityLabel="Montant cible du coffre"
            keyboardType="numeric"
            onChangeText={setTargetAmount}
            placeholder="Objectif (ex. 25 000,50, facultatif)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={targetAmount}
          />
          <TextInput
            accessibilityLabel="Contribution initiale"
            keyboardType="numeric"
            onChangeText={setInitialContribution}
            placeholder="Versement initial (facultatif)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={initialContribution}
          />
          <ActionButton
            accessibilityHint="Crée un coffre d’épargne privé avec un wallet dédié"
            disabled={submitting}
            onPress={() => void create()}
          >
            {submitting ? "Création…" : "Créer le coffre"}
          </ActionButton>
        </ScrollView>
      </FinanceActionSheet>
      {vaults?.map((vault) => {
        const targetPercent =
          vault.targetAmount === null || BigInt(vault.targetAmount) === 0n
            ? null
            : Math.min(100, Number((BigInt(vault.balance) * 100n) / BigInt(vault.targetAmount)));
        return (
          <View key={vault.id} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardHeading}>
                <Text style={styles.name}>{vault.title}</Text>
                <Text style={styles.category}>{vault.category}</Text>
              </View>
              <View
                style={[styles.statusPill, vault.status !== "ACTIVE" && styles.statusPillMuted]}
              >
                <Text style={styles.statusText}>
                  {vault.status === "ACTIVE"
                    ? "Actif"
                    : vault.status === "PAUSED"
                      ? "En pause"
                      : "Archivé"}
                </Text>
              </View>
            </View>
            <Text style={styles.amount}>
              {formatMinorAmount(vault.balance, vault.wallet.currencyCode)}
            </Text>
            {vault.targetAmount === null ? null : (
              <>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${String(targetPercent ?? 0)}%` as DimensionValue },
                    ]}
                  />
                </View>
                <View style={styles.progressMeta}>
                  <Text style={styles.text}>
                    Objectif {formatMinorAmount(vault.targetAmount, vault.wallet.currencyCode)}
                  </Text>
                  <Text style={styles.percent}>{targetPercent}%</Text>
                </View>
              </>
            )}
            <View style={styles.statusRow}>
              <Text style={styles.text}>
                {vault.withdrawalPolicy === "OWNER_APPROVAL"
                  ? "Retrait à approuver"
                  : "Retrait libre"}
              </Text>
            </View>
            {vault.status !== "ACTIVE" ? null : (
              <>
                <TextInput
                  accessibilityLabel={`Montant pour ${vault.title}`}
                  keyboardType="numeric"
                  onChangeText={(value) => {
                    setMovementAmounts((current) => ({ ...current, [vault.id]: value }));
                  }}
                  placeholder="Montant (ex. 25 000,50)"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  value={movementAmounts[vault.id] ?? ""}
                />
                <ActionButton
                  accessibilityHint="Alimente ce coffre"
                  disabled={submitting}
                  onPress={() => void move(vault, "fund")}
                >
                  Ajouter de l’argent
                </ActionButton>
                <ActionButton
                  accessibilityHint={
                    vault.withdrawalPolicy === "OWNER_APPROVAL"
                      ? "Envoie une demande de retrait au créateur du coffre"
                      : "Retire les fonds de ce coffre vers votre wallet principal"
                  }
                  disabled={submitting}
                  onPress={() => void move(vault, "withdraw")}
                  variant="secondary"
                >
                  {vault.withdrawalPolicy === "OWNER_APPROVAL" ? "Demander un retrait" : "Retirer"}
                </ActionButton>
                <Text style={styles.sectionLabel}>Alimentation automatique hebdomadaire</Text>
                <TextInput
                  accessibilityLabel={`Montant automatique pour ${vault.title}`}
                  keyboardType="numeric"
                  onChangeText={(value) => {
                    setRuleAmounts((current) => ({ ...current, [vault.id]: value }));
                  }}
                  placeholder="Montant (ex. 25 000,50)"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                  value={ruleAmounts[vault.id] ?? ""}
                />
                <DateField
                  accessibilityLabel={`Première date automatique pour ${vault.title}`}
                  minimumDate={new Date()}
                  onChange={(value) => {
                    setRuleDates((current) => ({ ...current, [vault.id]: value }));
                  }}
                  value={ruleDates[vault.id] ?? ""}
                />
                <ActionButton
                  accessibilityHint="Crée une règle hebdomadaire à partir de la première date choisie"
                  disabled={submitting}
                  onPress={() => void createWeeklyRule(vault)}
                  variant="secondary"
                >
                  Programmer chaque semaine
                </ActionButton>
                {
                  <>
                    <TextInput
                      accessibilityLabel={`Identifiant du participant pour ${vault.title}`}
                      onChangeText={(value) => {
                        setParticipantIds((current) => ({ ...current, [vault.id]: value }));
                      }}
                      placeholder={
                        vault.visibility === "SHARED"
                          ? "Identifiant d’un autre participant"
                          : "Identifiant du premier participant"
                      }
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                      value={participantIds[vault.id] ?? ""}
                    />
                    <ActionButton
                      accessibilityHint="Ajoute cet utilisateur comme contributeur et transforme le coffre en coffre partagé si nécessaire"
                      disabled={submitting || !(participantIds[vault.id] ?? "").trim()}
                      onPress={() => {
                        setSubmitting(true);
                        void addClientSavingsVaultParticipant(session, vault.id, {
                          userId: (participantIds[vault.id] ?? "").trim(),
                          role: "CONTRIBUTOR",
                        })
                          .then(() => {
                            setParticipantIds((current) => ({ ...current, [vault.id]: "" }));
                          })
                          .catch((caught: unknown) => {
                            setError(
                              caught instanceof Error ? caught.message : "Ajout impossible.",
                            );
                          })
                          .finally(() => {
                            setSubmitting(false);
                          });
                      }}
                      variant="secondary"
                    >
                      {vault.visibility === "SHARED"
                        ? "Ajouter un contributeur"
                        : "Partager ce coffre"}
                    </ActionButton>
                  </>
                }
                <ActionButton
                  accessibilityHint="Met ce coffre en pause"
                  disabled={submitting}
                  onPress={() => {
                    void updateClientSavingsVaultStatus(session, vault.id, "PAUSED")
                      .then(load)
                      .catch((caught: unknown) => {
                        setError(
                          caught instanceof Error ? caught.message : "Mise à jour impossible.",
                        );
                      });
                  }}
                  variant="secondary"
                >
                  Mettre en pause
                </ActionButton>
              </>
            )}
          </View>
        );
      })}
      {error === null ? null : <Text style={styles.error}>{error}</Text>}
    </ScrollView>
  );
}

function describeSavingsError(caught: unknown) {
  const message = caught instanceof Error ? caught.message : "";
  if (message.toLowerCase().includes("capability"))
    return "La création de coffres est désactivée. Activez « Coffres d’épargne » et les nouvelles opérations dans Mansa Control.";
  return message || "Création impossible.";
}

const styles = StyleSheet.create({
  container: { gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  subtitle: { color: colors.textMuted, fontSize: typography.body },
  card: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  hero: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
    padding: spacing.md,
  },
  heroLabel: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  heroValue: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  sheetContent: { gap: spacing.md, paddingBottom: spacing.md },
  input: {
    borderColor: colors.border,
    borderRadius: radius.sm,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.sm,
  },
  name: { color: colors.text, fontWeight: "700" },
  category: { color: colors.textMuted, fontSize: typography.caption },
  amount: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  cardHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.sm,
    justifyContent: "space-between",
  },
  cardHeading: { flex: 1, gap: 3 },
  text: { color: colors.textMuted },
  error: { color: colors.danger },
  statusRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  statusPill: {
    backgroundColor: colors.success,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  statusPillMuted: { backgroundColor: colors.surfaceRaised },
  statusText: { color: colors.primaryText, fontSize: typography.caption, fontWeight: "700" },
  progressTrack: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    height: 8,
    overflow: "hidden",
  },
  progressFill: { backgroundColor: colors.primary, borderRadius: radius.pill, height: "100%" },
  progressMeta: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  percent: { color: colors.text, fontSize: typography.caption, fontWeight: "800" },
  sectionLabel: {
    color: colors.text,
    fontSize: typography.caption,
    fontWeight: "700",
    marginTop: spacing.sm,
  },
});
