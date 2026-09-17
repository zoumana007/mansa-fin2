import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import { ActionButton } from "./ActionButton";
import type { ClientSession } from "../api/client-session";
import {
  getAnalyticalSplitContext,
  replaceAnalyticalSplit,
  type AnalyticalSplitContext,
} from "../api/analytical-splits";
import {
  analyticalAmountForInput,
  analyticalDraftToAllocations,
  type AnalyticalDraftLine,
} from "../utils/analytical-editor";
import { formatMinorAmount } from "../api/wallet";
import { colors, radius, spacing, typography } from "../theme/tokens";

type DraftRow = AnalyticalDraftLine & { id: number };

/** Mount with a transaction/session key so drafts cannot cross accounts or transactions. */
export function AnalyticalSplitEditor({
  session,
  transactionId,
  onBack,
  backAction,
}: {
  session: ClientSession;
  transactionId: string;
  onBack: () => void;
  backAction: RefObject<(() => void) | null>;
}) {
  const [context, setContext] = useState<AnalyticalSplitContext | null>(null);
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [phase, setPhase] = useState<"loading" | "ready" | "saving" | "error">("loading");
  const [message, setMessage] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [dirty, setDirty] = useState(false);
  const sequence = useRef(0);
  const nextId = useRef(0);
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    const ticket = ++sequence.current;
    busy.current = true;
    setPhase("loading");
    setMessage(null);
    setSuccess(false);
    try {
      const loaded = await getAnalyticalSplitContext(session, transactionId);
      if (ticket !== sequence.current) return;
      setContext(loaded);
      setRows(
        (loaded.revision?.allocations ?? [{ category: "", amount: loaded.baseAmount }]).map(
          (line) => ({
            id: ++nextId.current,
            category: line.category,
            amount: analyticalAmountForInput(line.amount, loaded.currencyCode),
          }),
        ),
      );
      setDirty(false);
      setPhase("ready");
    } catch (caught) {
      if (ticket !== sequence.current) return;
      setPhase("error");
      setMessage(caught instanceof Error ? caught.message : "Répartition indisponible.");
    } finally {
      if (ticket === sequence.current) busy.current = false;
    }
  }, [session, transactionId]);

  useEffect(() => {
    void load();
    return () => {
      sequence.current += 1;
      busy.current = false;
    };
  }, [load]);

  let allocations: ReturnType<typeof analyticalDraftToAllocations> | null = null;
  let validation: string | null = null;
  if (context !== null) {
    try {
      allocations = analyticalDraftToAllocations(rows, context.currencyCode);
    } catch (caught) {
      validation = caught instanceof Error ? caught.message : "Vérifiez la répartition.";
    }
  }
  const remainder =
    allocations === null || context === null
      ? null
      : BigInt(context.baseAmount) -
        allocations.reduce((sum, line) => sum + BigInt(line.amount), 0n);
  const editable = phase === "ready";

  const save = async () => {
    if (busy.current || !editable || context === null || allocations === null || remainder !== 0n)
      return;
    const ticket = ++sequence.current;
    busy.current = true;
    setPhase("saving");
    setMessage(null);
    setSuccess(false);
    try {
      await replaceAnalyticalSplit(
        session,
        transactionId,
        context.currencyCode,
        allocations,
        context.revision?.version ?? 0,
      );
      if (ticket !== sequence.current) return;
      setContext({
        ...context,
        revision: {
          version: (context.revision?.version ?? 0) + 1,
          currencyCode: context.currencyCode,
          allocations,
        },
      });
      setRows((current) =>
        current.map((row, index) => ({
          ...row,
          category: allocations[index]?.category ?? row.category,
        })),
      );
      setDirty(false);
      setSuccess(true);
      setPhase("ready");
    } catch (caught) {
      if (ticket !== sequence.current) return;
      // A lost response may hide a committed change: require a fresh read before another write.
      setPhase("error");
      setMessage(
        caught instanceof Error
          ? caught.message
          : "Enregistrement non confirmé. Rechargez la répartition.",
      );
    } finally {
      if (ticket === sequence.current) busy.current = false;
    }
  };

  const confirmDiscard = (action: () => void) => {
    if (!dirty) {
      action();
      return;
    }
    Alert.alert(
      "Abandonner les modifications ?",
      "Les modifications non enregistrées seront perdues.",
      [
        { text: "Continuer la saisie", style: "cancel" },
        { text: "Abandonner", style: "destructive", onPress: action },
      ],
    );
  };

  useEffect(() => {
    backAction.current = () => {
      if (phase === "saving") return;
      if (!dirty) {
        onBack();
        return;
      }
      Alert.alert(
        "Abandonner les modifications ?",
        "Les modifications non enregistrées seront perdues.",
        [
          { text: "Continuer la saisie", style: "cancel" },
          { text: "Abandonner", style: "destructive", onPress: onBack },
        ],
      );
    };
    return () => {
      backAction.current = null;
    };
  }, [backAction, dirty, onBack, phase]);

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Répartir par catégorie
      </Text>
      <Text style={styles.body}>Cette répartition ajuste vos analyses et vos budgets.</Text>
      {context === null ? null : (
        <GlassPanel>
          <Text style={styles.body}>Montant à répartir</Text>
          <Text style={styles.title}>
            {formatMinorAmount(context.baseAmount, context.currencyCode)}
          </Text>
          {context.revision === null ? null : (
            <Text style={styles.body}>Catégories définies par vous</Text>
          )}
        </GlassPanel>
      )}
      {phase === "loading" ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Chargement de la répartition…
        </Text>
      ) : null}
      {rows.map((row, index) => (
        <GlassPanel key={row.id}>
          <TextInput
            accessibilityLabel={`Catégorie ${String(index + 1)}`}
            maxLength={80}
            placeholder="Catégorie"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={row.category}
            editable={editable}
            onChangeText={(category) => {
              setDirty(true);
              setSuccess(false);
              setRows((current) =>
                current.map((item) => (item.id === row.id ? { ...item, category } : item)),
              );
            }}
          />
          <TextInput
            accessibilityLabel={`Montant ${String(index + 1)} en ${context?.currencyCode ?? ""}`}
            keyboardType="decimal-pad"
            maxLength={24}
            placeholder={`Montant en ${context?.currencyCode ?? ""}`}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={row.amount}
            editable={editable}
            onChangeText={(amount) => {
              setDirty(true);
              setSuccess(false);
              setRows((current) =>
                current.map((item) => (item.id === row.id ? { ...item, amount } : item)),
              );
            }}
          />
          <ActionButton
            accessibilityHint={`Retire la catégorie ${String(index + 1)}`}
            variant="secondary"
            disabled={!editable || rows.length <= 1}
            onPress={() => {
              setDirty(true);
              setSuccess(false);
              setRows((current) => current.filter((item) => item.id !== row.id));
            }}
          >
            Retirer
          </ActionButton>
        </GlassPanel>
      ))}
      <ActionButton
        accessibilityHint="Ajoute une catégorie"
        variant="secondary"
        disabled={!editable || rows.length >= 100}
        onPress={() => {
          const row = { id: ++nextId.current, category: "", amount: "" };
          setDirty(true);
          setSuccess(false);
          setRows((current) => [...current, row]);
        }}
      >
        Ajouter une catégorie
      </ActionButton>
      {validation === null ? null : <Text style={styles.body}>{validation}</Text>}
      {remainder === null || context === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          {remainder < 0n ? "Dépassement" : "Reste à répartir"} :{" "}
          {formatMinorAmount(
            (remainder < 0n ? -remainder : remainder).toString(),
            context.currencyCode,
          )}
        </Text>
      )}
      {message === null ? null : (
        <Text accessibilityRole="alert" style={styles.error}>
          {message}
        </Text>
      )}
      {success ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Répartition enregistrée. Vos analyses et budgets utilisent ces catégories.
        </Text>
      ) : null}
      <ActionButton
        accessibilityHint="Enregistre les catégories et leurs montants"
        disabled={!editable || allocations === null || remainder !== 0n || (success && !dirty)}
        onPress={() => {
          void save();
        }}
      >
        {phase === "saving" ? "Enregistrement…" : "Enregistrer"}
      </ActionButton>
      <ActionButton
        accessibilityHint="Recharge la dernière répartition enregistrée"
        variant="secondary"
        disabled={phase === "loading" || phase === "saving"}
        onPress={() => {
          confirmDiscard(() => {
            void load();
          });
        }}
      >
        Recharger
      </ActionButton>
      <ActionButton
        accessibilityHint="Retourne au détail de la transaction"
        variant="secondary"
        disabled={phase === "saving"}
        onPress={() => {
          confirmDiscard(onBack);
        }}
      >
        Retour au détail
      </ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body },
  error: { color: colors.text, fontSize: typography.body },
  input: {
    color: colors.text,
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    padding: spacing.md,
  },
});
