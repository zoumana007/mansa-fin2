import { useCallback, useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { randomUUID } from "expo-crypto";
import type { DimensionValue } from "react-native";

import type { ClientRuntime } from "../api/client-session";
import {
  addClientSavingsVaultParticipant,
  getClientSavingsFundingWallet,
  listClientSavingsVaults,
  updateClientSavingsVaultStatus,
  type ClientSavingsVault,
  type ClientSavingsRule,
} from "../api/savings";
import { formatMinorAmount } from "../api/wallet";
import { loadBalanceVisibility } from "../api/wallet-preferences";
import { assertSavingsWalletScope, financeMinorAmount } from "../api/finance-inputs";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { DateField } from "../components/DateField";
import { FinanceActionSheet } from "../components/FinanceActionSheet";
import { SavingsVaultDetailsSheet } from "../components/SavingsVaultDetailsSheet";
import { GlassPanel, useReducedMotion } from "@mansa/mobile-ui";
import { MansaIcon } from "../components/MansaIcon";
import { useClientMotionSettings } from "../components/ClientMotionPreferences";
import { colors, radius, spacing, typography } from "../theme/tokens";
import {
  createSavingsJourney,
  savingsFutureDate,
  savingsRuleSchedule,
} from "../utils/savings-journey";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import { createPrivateSavingsMovement } from "../services/savings-movement";
import type { SavingsMovementRecord } from "../services/savings-movement-flow";
import { savingsVaultAccess } from "../utils/savings-vault-access";
import { createPrivateSavingsCommand } from "../services/savings-command";
import type { SavingsCommand, SavingsCommandRecord } from "../services/savings-command-flow";

export function SavingsVaultsScreen(props: ClientRuntime) {
  if (props.session === null || props.connectionState !== "online")
    return <ContentState message="Connectez-vous pour gérer vos coffres." state="empty" />;
  return (
    <SavingsVaultsContent
      key={`${props.session.apiBaseUrl}:${props.session.payerWalletId}`}
      {...props}
    />
  );
}

function SavingsVaultsContent({ session, connectionState }: ClientRuntime) {
  const [celebration, setCelebration] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();
  const motion = useClientMotionSettings();
  useEffect(() => {
    if (celebration === null) return;
    const timer = setTimeout(() => setCelebration(null), 4200);
    return () => clearTimeout(timer);
  }, [celebration]);
  const [vaults, setVaults] = useState<ClientSavingsVault[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [balanceVisible, setBalanceVisible] = useState(false);
  useEffect(() => {
    let active = true;
    void loadBalanceVisibility().then((visible) => {
      if (active) setBalanceVisible(visible);
    });
    return () => {
      active = false;
    };
  }, []);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [initialContribution, setInitialContribution] = useState("");
  const [movementAmounts, setMovementAmounts] = useState<Record<string, string>>({});
  const [participantIds, setParticipantIds] = useState<Record<string, string>>({});
  const [ruleAmounts, setRuleAmounts] = useState<Record<string, string>>({});
  const [ruleDates, setRuleDates] = useState<Record<string, string>>({});
  const [ruleFrequencies, setRuleFrequencies] = useState<
    Record<string, ClientSavingsRule["frequency"]>
  >({});
  const [ruleIntervals, setRuleIntervals] = useState<Record<string, string>>({});
  const [detailsVault, setDetailsVault] = useState<ClientSavingsVault | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [journey] = useState(() => createSavingsJourney(randomUUID));
  const [requests] = useState(createDocumentRequestGate);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pendingMovement, setPendingMovement] = useState<SavingsMovementRecord | null>(null);
  const [movementReady, setMovementReady] = useState(false);
  const [pendingCommand, setPendingCommand] = useState<SavingsCommandRecord | null>(null);
  const [commandReady, setCommandReady] = useState(false);

  const restoreCommand = useCallback(async () => {
    if (session === null) return;
    const current = requests.begin("command-recovery");
    try {
      const flow = await createPrivateSavingsCommand(session);
      const saved = await flow.restore();
      if (current()) {
        setPendingCommand(saved);
        setCommandReady(true);
        if (saved !== null) {
          setCreating(false);
          setDetailsVault(null);
        }
      }
    } catch {
      if (current()) {
        setCommandReady(false);
        setError(
          "Impossible de vérifier la demande enregistrée. Aucune nouvelle demande ne sera envoyée.",
        );
      }
    }
  }, [session, requests]);

  const restoreMovement = useCallback(async () => {
    if (session === null) return;
    const current = requests.begin("movement-recovery");
    try {
      const flow = await createPrivateSavingsMovement(session);
      const saved = await flow.restore();
      if (current()) {
        setPendingMovement(saved);
        setMovementReady(true);
      }
    } catch {
      if (current()) {
        setMovementReady(false);
        setError(
          "Impossible de vérifier le mouvement enregistré. Aucun nouveau mouvement ne sera envoyé.",
        );
      }
    }
  }, [session, requests]);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = requests.begin("list");
    setLoading(true);
    setLoadError(null);
    try {
      const result = await listClientSavingsVaults(session);
      if (current()) {
        setVaults(result);
        return result;
      }
    } catch {
      if (current()) {
        setVaults(null);
        setLoadError("Impossible d’actualiser les coffres. Réessayez.");
      }
    } finally {
      if (current()) setLoading(false);
    }
    return undefined;
  }, [connectionState, session, requests]);

  useEffect(() => {
    setSubmitting(false);
    setMovementReady(false);
    setPendingMovement(null);
    setCommandReady(false);
    setPendingCommand(null);
    void restoreCommand();
    void restoreMovement();
    void load();
    return () => {
      requests.invalidate();
    };
  }, [load, requests, restoreMovement, restoreCommand]);

  const submitCommand = async (command: SavingsCommand, current: () => boolean) => {
    if (session === null || !commandReady || pendingCommand !== null)
      throw Error("Vérifiez d’abord la demande enregistrée.");
    const flow = await createPrivateSavingsCommand(session);
    if (!current()) return;
    try {
      const saved = await flow.submit(command);
      if (current() && saved.confirmedId !== null) await flow.acknowledge(saved.confirmedId);
    } finally {
      if (current()) await restoreCommand();
    }
  };

  const runAction = async (task: (current: () => boolean) => Promise<void>) => {
    if (journey.isBusy()) return;
    const current = requests.begin("action");
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await journey.run(() => task(current));
    } catch (caught) {
      if (current()) setError(describeSavingsError(caught));
    } finally {
      if (current()) setSubmitting(false);
    }
  };

  const create = async () => {
    if (session === null || title.trim() === "" || category.trim() === "") {
      setError("Renseignez un nom, une catégorie et des montants valides.");
      return;
    }
    await runAction(async (current) => {
      const date = savingsFutureDate(targetDate);
      const wallet = await getClientSavingsFundingWallet(session);
      if (!current()) return;
      const targetMinor =
        targetAmount.trim() === "" ? null : financeMinorAmount(targetAmount, wallet.currencyCode);
      const initialMinor =
        initialContribution.trim() === ""
          ? null
          : financeMinorAmount(initialContribution, wallet.currencyCode);
      if (
        (targetAmount.trim() !== "" && targetMinor === null) ||
        (initialContribution.trim() !== "" && initialMinor === null)
      ) {
        setError("Saisissez des montants valides dans la devise de votre wallet.");
        return;
      }
      const body = {
        sourceWalletId: wallet.id,
        title: title.trim(),
        category: category.trim(),
        ...(targetMinor === null ? {} : { targetAmount: targetMinor }),
        ...(initialMinor === null ? {} : { initialContribution: initialMinor }),
        ...(date === undefined ? {} : { targetDate: date }),
      };
      await submitCommand({ kind: "create", currencyCode: wallet.currencyCode, body }, current);
      if (!current()) return;
      setTitle("");
      setCategory("");
      setTargetAmount("");
      setInitialContribution("");
      setTargetDate("");
      setCreating(false);
      setNotice("Coffre créé. Le solde affiché provient du Ledger.");
      await load();
    });
  };

  const move = async (vault: ClientSavingsVault, direction: "fund" | "withdraw") => {
    if (session === null) return;
    const access = savingsVaultAccess(vault);
    if (direction === "fund" ? !access.canFund : !access.canWithdraw) return;
    const amount = movementAmounts[vault.id] ?? "";
    const minor = financeMinorAmount(amount, vault.wallet.currencyCode);
    if (minor === null) {
      setError("Renseignez un montant positif.");
      return;
    }
    await runAction(async (current) => {
      const wallet = await getClientSavingsFundingWallet(session);
      if (!current()) return;
      assertSavingsWalletScope(wallet, vault.wallet);
      const body = { walletId: wallet.id, amount: minor };
      let confirmed = false;
      if (direction === "withdraw" && vault.withdrawalPolicy === "OWNER_APPROVAL") {
        await submitCommand(
          { kind: "request", currencyCode: vault.wallet.currencyCode, vaultId: vault.id, body },
          current,
        );
      } else {
        const flow = await createPrivateSavingsMovement(session);
        if (!current()) return;
        try {
          const result = await flow.submit({
            vaultId: vault.id,
            walletId: wallet.id,
            amount: minor,
            direction,
            currencyCode: vault.wallet.currencyCode,
          });
          if (current() && result.confirmed !== null) {
            await flow.acknowledge(result.confirmed.id);
            confirmed = true;
          }
        } finally {
          if (current()) await restoreMovement();
        }
      }
      if (!current()) return;
      setMovementAmounts((current) => ({ ...current, [vault.id]: "" }));
      setNotice(
        direction === "withdraw" && vault.withdrawalPolicy === "OWNER_APPROVAL"
          ? "Demande de retrait transmise. Aucun retrait n’est confirmé à ce stade."
          : "Mouvement confirmé par Mansa. Actualisation du solde…",
      );
      const refreshed = await load();
      const updated = refreshed?.find(item => item.id === vault.id);
      if (current() && confirmed && direction === "fund" && updated && vault.targetAmount !== null &&
          updated.targetAmount === vault.targetAmount && BigInt(vault.targetAmount) > 0n &&
          BigInt(vault.balance) < BigInt(vault.targetAmount) && BigInt(updated.balance) >= BigInt(vault.targetAmount)) {
        setCelebration(updated.title);
        if (motion?.preferences.vibration === true)
          void import("expo-haptics").then(({ notificationAsync, NotificationFeedbackType }) => notificationAsync(NotificationFeedbackType.Success)).catch(() => undefined);
      }
    });
  };

  const recoverMovement = async (acknowledge: boolean) => {
    if (session === null) return;
    await runAction(async (current) => {
      const flow = await createPrivateSavingsMovement(session);
      if (!current()) return;
      try {
        if (acknowledge) {
          if (pendingMovement?.confirmed === null || pendingMovement === null) return;
          await flow.acknowledge(pendingMovement.confirmed.id);
          if (current()) {
            setMovementAmounts((amounts) => ({ ...amounts, [pendingMovement.intent.vaultId]: "" }));
            setNotice("Vérification terminée. Le mouvement confirmé reste dans l’historique.");
          }
        } else {
          const result = await flow.reconcile();
          if (current()) {
            setPendingMovement(result);
            setNotice(
              result === null
                ? "Aucun mouvement enregistré."
                : "Mouvement confirmé par Mansa. Aucun second débit créé.",
            );
          }
        }
        await load();
      } finally {
        if (current()) await restoreMovement();
      }
    });
  };

  const recoverCommand = async () => {
    if (session === null) return;
    await runAction(async (current) => {
      const flow = await createPrivateSavingsCommand(session);
      if (!current()) return;
      try {
        if (pendingCommand?.confirmedId != null) {
          await flow.acknowledge(pendingCommand.confirmedId);
          if (current()) {
            if (pendingCommand.command.kind === "create") {
              setTitle("");
              setCategory("");
              setTargetAmount("");
              setTargetDate("");
              setInitialContribution("");
              setCreating(false);
            } else if (pendingCommand.command.kind === "rule") {
              const vaultId = pendingCommand.command.vaultId;
              setRuleAmounts((values) => ({ ...values, [vaultId]: "" }));
              setRuleDates((values) => ({ ...values, [vaultId]: "" }));
            } else {
              const vaultId = pendingCommand.command.vaultId;
              setMovementAmounts((values) => ({ ...values, [vaultId]: "" }));
            }
            setNotice("Demande confirmée. Vérification terminée.");
          }
        } else {
          const saved = await flow.reconcile();
          if (current()) {
            setPendingCommand(saved);
            setNotice(
              saved === null
                ? "Aucune demande enregistrée."
                : "Demande confirmée par Mansa. Un retrait demandé n’est pas un retrait exécuté.",
            );
          }
        }
        await load();
      } finally {
        if (current()) await restoreCommand();
      }
    });
  };

  const createRule = async (vault: ClientSavingsVault) => {
    if (session === null || !savingsVaultAccess(vault).owner) return;
    const amount = ruleAmounts[vault.id] ?? "";
    const firstExecutionAt = ruleDates[vault.id] ?? "";
    const minor = financeMinorAmount(amount, vault.wallet.currencyCode);
    if (minor === null || Number.isNaN(new Date(firstExecutionAt).getTime())) {
      setError("Indiquez un montant positif et une première date valide.");
      return;
    }
    await runAction(async (current) => {
      const schedule = savingsRuleSchedule(
        ruleFrequencies[vault.id] ?? "WEEKLY",
        firstExecutionAt,
        ruleIntervals[vault.id] ?? "",
      );
      const wallet = await getClientSavingsFundingWallet(session);
      if (!current()) return;
      assertSavingsWalletScope(wallet, vault.wallet);
      const body = {
        sourceWalletId: wallet.id,
        amount: minor,
        ...schedule,
      };
      await submitCommand(
        { kind: "rule", currencyCode: vault.wallet.currencyCode, vaultId: vault.id, body },
        current,
      );
      if (!current()) return;
      setRuleAmounts((current) => ({ ...current, [vault.id]: "" }));
      setRuleDates((current) => ({ ...current, [vault.id]: "" }));
      setNotice(
        "Programmation enregistrée. Les versements restent soumis aux contrôles du serveur.",
      );
      setDetailsVault(vault);
    });
  };

  const setVaultStatus = async (vault: ClientSavingsVault, status: "ACTIVE" | "PAUSED") => {
    if (session === null) return;
    await runAction(async (current) => {
      await updateClientSavingsVaultStatus(session, vault.id, status);
      if (!current()) return;
      setNotice(status === "ACTIVE" ? "Coffre repris." : "Coffre mis en pause.");
      await load();
    });
  };

  const addParticipant = async (vault: ClientSavingsVault) => {
    if (session === null) return;
    await runAction(async (current) => {
      await addClientSavingsVaultParticipant(session, vault.id, {
        userId: (participantIds[vault.id] ?? "").trim(),
        role: "CONTRIBUTOR",
      });
      if (!current()) return;
      setParticipantIds((previous) => ({ ...previous, [vault.id]: "" }));
      setNotice("Contributeur ajouté. Les retraits de ce coffre sont soumis à approbation.");
      setDetailsVault(vault);
      await load();
    });
  };

  if (session === null)
    return <ContentState message="Connectez-vous pour gérer vos coffres." state="empty" />;
  if (connectionState !== "online")
    return <ContentState message="Les coffres nécessitent une connexion." state="empty" />;
  return (
    <>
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
          disabled={submitting}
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
          if (!submitting) setCreating(false);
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
            maxLength={150}
            editable={!submitting}
            onChangeText={setTitle}
            placeholder="Ex. Urgence"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={title}
          />
          <TextInput
            accessibilityLabel="Catégorie du coffre"
            maxLength={80}
            editable={!submitting}
            onChangeText={setCategory}
            placeholder="Ex. urgence, voyage, études"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={category}
          />
          <TextInput
            accessibilityLabel="Montant cible du coffre"
            editable={!submitting}
            keyboardType="numeric"
            onChangeText={setTargetAmount}
            placeholder="Objectif (ex. 25 000,50, facultatif)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={targetAmount}
          />
          <TextInput
            accessibilityLabel="Contribution initiale"
            editable={!submitting}
            keyboardType="numeric"
            onChangeText={setInitialContribution}
            placeholder="Versement initial (facultatif)"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={initialContribution}
          />
          <DateField
            accessibilityLabel="Date cible du coffre (facultative)"
            minimumDate={new Date()}
            onChange={(value) => {
              if (!submitting) setTargetDate(value);
            }}
            value={targetDate}
          />
          {targetDate === "" ? null : (
            <ActionButton
              accessibilityHint="Retire la date cible facultative"
              disabled={submitting}
              onPress={() => {
                setTargetDate("");
              }}
              variant="secondary"
            >
              Sans date cible
            </ActionButton>
          )}
          <ActionButton
            accessibilityHint="Crée un coffre d’épargne privé avec un wallet dédié"
            disabled={submitting || !commandReady || pendingCommand !== null}
            onPress={() => void create()}
          >
            {submitting ? "Création…" : "Créer le coffre"}
          </ActionButton>
        </ScrollView>
      </FinanceActionSheet>
      {detailsVault === null ? null : (
        <SavingsVaultDetailsSheet
          key={detailsVault.id}
          session={session}
          vault={detailsVault}
          balanceVisible={balanceVisible}
          canArchive={
            movementReady && pendingMovement === null && commandReady && pendingCommand === null
          }
          onArchived={() => {
            setDetailsVault(null);
            void load();
          }}
          onClose={() => {
            setDetailsVault(null);
          }}
          onChanged={() => {
            void load();
          }}
        />
      )}
      <ActionButton
        accessibilityHint="Relit les coffres et leur solde depuis Mansa"
        disabled={submitting || loading}
        onPress={() => {
          setError(null);
          void load();
        }}
        variant="secondary"
      >
        Actualiser les coffres
      </ActionButton>
      {notice === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.text}>
          {notice}
        </Text>
      )}
      {!commandReady ? (
        <ActionButton
          disabled={submitting}
          variant="secondary"
          accessibilityHint="Relit la demande privée sans l’envoyer au serveur"
          onPress={() => {
            void restoreCommand();
          }}
        >
          Vérifier la demande enregistrée
        </ActionButton>
      ) : pendingCommand === null ? null : (
        <GlassPanel>
          <Text accessibilityRole="header" style={styles.name}>
            {pendingCommand.confirmedId === null ? "Demande à vérifier" : "Demande confirmée"}
          </Text>
          <Text style={styles.text}>
            {pendingCommand.command.kind === "create"
              ? `Création du coffre « ${pendingCommand.command.body.title} »`
              : pendingCommand.command.kind === "rule"
                ? "Création d’une programmation"
                : "Demande de retrait à approuver"}
          </Text>
          <Text style={styles.text}>
            {pendingCommand.command.kind === "create"
              ? pendingCommand.command.body.initialContribution === undefined
                ? "Sans versement initial."
                : `Versement initial : ${formatMinorAmount(pendingCommand.command.body.initialContribution, pendingCommand.command.currencyCode)}`
              : `Montant : ${formatMinorAmount(pendingCommand.command.body.amount, pendingCommand.command.currencyCode)} · Coffre : ${pendingCommand.command.vaultId}`}
          </Text>
          <Text style={styles.text}>
            {pendingCommand.confirmedId === null
              ? "La reprise renvoie uniquement la demande enregistrée avec la même clé. Elle peut terminer sa création ; aucune demande n’est envoyée automatiquement au démarrage."
              : "La création est confirmée. Une demande de retrait reste soumise à approbation et ne confirme aucun débit."}
          </Text>
          <ActionButton
            disabled={submitting}
            accessibilityHint="Reprend la demande d’origine ou termine sa vérification si elle est confirmée"
            onPress={() => {
              void recoverCommand();
            }}
          >
            {pendingCommand.confirmedId === null
              ? "Reprendre la demande enregistrée"
              : "Terminer la vérification de la demande"}
          </ActionButton>
        </GlassPanel>
      )}
      {!movementReady ? (
        <ActionButton
          disabled={submitting}
          accessibilityHint="Relit le mouvement conservé sur cet appareil sans envoyer d’argent"
          onPress={() => {
            void restoreMovement();
          }}
          variant="secondary"
        >
          Vérifier le mouvement enregistré
        </ActionButton>
      ) : pendingMovement === null ? null : (
        <GlassPanel>
          <Text accessibilityRole="header" style={styles.name}>
            {pendingMovement.confirmed === null ? "Mouvement à vérifier" : "Mouvement confirmé"}
          </Text>
          <Text style={styles.text}>
            {pendingMovement.intent.direction === "fund"
              ? "Versement au coffre"
              : "Retrait du coffre"}{" "}
            ·{" "}
            {formatMinorAmount(pendingMovement.intent.amount, pendingMovement.intent.currencyCode)}
          </Text>
          <Text style={styles.text}>Coffre : {pendingMovement.intent.vaultId}</Text>
          <Text style={styles.text}>
            {pendingMovement.confirmed === null
              ? "Le résultat n’est pas encore confirmé. La reprise conserve la même demande et la même clé ; elle peut terminer le mouvement s’il n’avait pas encore été exécuté."
              : "Mansa a confirmé ce mouvement. Vous pouvez terminer cette vérification avant une nouvelle opération."}
          </Text>
          <ActionButton
            disabled={submitting}
            accessibilityHint={
              pendingMovement.confirmed === null
                ? "Reprend explicitement la même demande sans changer sa clé"
                : "Ferme uniquement la vérification du mouvement confirmé"
            }
            onPress={() => {
              void recoverMovement(pendingMovement.confirmed !== null);
            }}
          >
            {pendingMovement.confirmed === null
              ? "Reprendre la même demande"
              : "Terminer la vérification"}
          </ActionButton>
        </GlassPanel>
      )}
      {loading ? <ContentState message="Chargement des coffres…" state="loading" /> : null}
      {loadError === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {loadError}
        </Text>
      )}
      {!loading && vaults?.length === 0 ? (
        <ContentState message="Aucun coffre pour le moment." state="empty" />
      ) : null}
      {vaults?.map((vault) => {
        const access = savingsVaultAccess(vault);
        const targetPercent =
          !balanceVisible || vault.targetAmount === null || BigInt(vault.targetAmount) === 0n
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
              {balanceVisible
                ? formatMinorAmount(vault.balance, vault.wallet.currencyCode)
                : "Montant masqué"}
            </Text>
            {vault.targetDate === null ? null : (
              <Text style={styles.text}>
                Objectif au{" "}
                {new Intl.DateTimeFormat("fr-FR", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                }).format(new Date(vault.targetDate))}
              </Text>
            )}
            {!balanceVisible || vault.targetAmount === null ? null : (
              <Text style={styles.text}>
                Reste à épargner :{" "}
                {formatMinorAmount(
                  (BigInt(vault.targetAmount) > BigInt(vault.balance)
                    ? BigInt(vault.targetAmount) - BigInt(vault.balance)
                    : 0n
                  ).toString(),
                  vault.wallet.currencyCode,
                )}
              </Text>
            )}
            {!balanceVisible || vault.targetAmount === null ? null : (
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
              <Text style={styles.text}>{access.label}</Text>
              <Text style={styles.text}>
                {vault.withdrawalPolicy === "OWNER_APPROVAL"
                  ? "Retrait à approuver"
                  : "Retrait libre"}
              </Text>
            </View>
            {!access.owner ? null : (
              <ActionButton
                accessibilityHint="Consulte les participants et les programmations réelles de ce coffre"
                disabled={submitting}
                onPress={() => {
                  setDetailsVault(vault);
                }}
                variant="secondary"
              >
                Participants et programmations
              </ActionButton>
            )}
            {access.owner && vault.status === "PAUSED" ? (
              <ActionButton
                accessibilityHint="Demande au serveur de reprendre ce coffre"
                disabled={submitting}
                onPress={() => void setVaultStatus(vault, "ACTIVE")}
                variant="secondary"
              >
                Reprendre le coffre
              </ActionButton>
            ) : null}
            {vault.status !== "ACTIVE" || (!access.owner && !access.canFund) ? null : (
              <>
                <TextInput
                  accessibilityLabel={`Montant pour ${vault.title}`}
                  editable={!submitting}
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
                  disabled={
                    submitting || !access.canFund || !movementReady || pendingMovement !== null
                  }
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
                  disabled={
                    submitting ||
                    !access.canWithdraw ||
                    !movementReady ||
                    pendingMovement !== null ||
                    !commandReady ||
                    pendingCommand !== null
                  }
                  onPress={() => void move(vault, "withdraw")}
                  variant="secondary"
                >
                  {vault.withdrawalPolicy === "OWNER_APPROVAL" ? "Demander un retrait" : "Retirer"}
                </ActionButton>
                {!access.owner ? null : (
                  <>
                    <Text style={styles.sectionLabel}>Alimentation programmée</Text>
                    <View style={styles.frequencyRow}>
                      {(
                        [
                          ["WEEKLY", "Semaine"],
                          ["MONTHLY", "Mois"],
                          ["CUSTOM_DAYS", "Personnalisée"],
                        ] as const
                      ).map(([value, label]) => (
                        <Pressable
                          accessibilityRole="radio"
                          accessibilityState={{
                            selected: (ruleFrequencies[vault.id] ?? "WEEKLY") === value,
                            disabled: submitting,
                          }}
                          disabled={submitting}
                          key={value}
                          onPress={() => {
                            setRuleFrequencies((previous) => ({ ...previous, [vault.id]: value }));
                          }}
                          style={styles.frequencyChoice}
                        >
                          <Text style={styles.text}>
                            {(ruleFrequencies[vault.id] ?? "WEEKLY") === value ? "✓ " : ""}
                            {label}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                    {ruleFrequencies[vault.id] !== "CUSTOM_DAYS" ? null : (
                      <TextInput
                        accessibilityLabel={`Nombre de jours entre versements pour ${vault.title}`}
                        keyboardType="number-pad"
                        editable={!submitting}
                        onChangeText={(value) => {
                          setRuleIntervals((previous) => ({ ...previous, [vault.id]: value }));
                        }}
                        placeholder="Nombre de jours"
                        placeholderTextColor={colors.textMuted}
                        style={styles.input}
                        value={ruleIntervals[vault.id] ?? ""}
                      />
                    )}
                    <TextInput
                      accessibilityLabel={`Montant automatique pour ${vault.title}`}
                      editable={!submitting}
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
                        if (!submitting)
                          setRuleDates((current) => ({ ...current, [vault.id]: value }));
                      }}
                      value={ruleDates[vault.id] ?? ""}
                    />
                    <ActionButton
                      accessibilityHint="Enregistre la fréquence, le montant et la première date de versement choisis"
                      disabled={submitting || !commandReady || pendingCommand !== null}
                      onPress={() => void createRule(vault)}
                      variant="secondary"
                    >
                      Enregistrer la programmation
                    </ActionButton>
                    {
                      <>
                        <TextInput
                          accessibilityLabel={`Identifiant du participant pour ${vault.title}`}
                          editable={!submitting}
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
                          onPress={() => void addParticipant(vault)}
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
                      onPress={() => void setVaultStatus(vault, "PAUSED")}
                      variant="secondary"
                    >
                      Mettre en pause
                    </ActionButton>
                  </>
                )}
              </>
            )}
          </View>
        );
      })}
      {error === null ? null : <Text style={styles.error}>{error}</Text>}
    </ScrollView>
    <Modal visible={celebration !== null} transparent animationType={reducedMotion ? "none" : "fade"} onRequestClose={() => setCelebration(null)}>
      <View style={styles.celebrationBackdrop}>
        <View accessibilityViewIsModal style={styles.celebrationCard}>
          <MansaIcon name="sparkle" color="#69C5A3" size={30} />
          <Text accessibilityRole="header" style={styles.title}>Objectif atteint</Text>
          <Text style={styles.subtitle}>{celebration}</Text>
          <ActionButton accessibilityHint="Ferme le message et revient aux coffres" onPress={() => setCelebration(null)}>Continuer</ActionButton>
        </View>
      </View>
    </Modal>
    </>
  );
}

function describeSavingsError(caught: unknown) {
  const message = caught instanceof Error ? caught.message : "";
  if (message.toLowerCase().includes("capability"))
    return "La création de coffres est désactivée. Activez « Coffres d’épargne » et les nouvelles opérations dans Mansa Control.";
  return message || "Création impossible.";
}

const styles = StyleSheet.create({
  celebrationBackdrop: { flex: 1, justifyContent: "center", alignItems: "center", padding: spacing.lg, backgroundColor: "rgba(0,0,0,0.28)" },
  celebrationCard: { width: "100%", maxWidth: 310, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm, alignItems: "center" },
  frequencyRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  frequencyChoice: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    padding: spacing.sm,
  },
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
