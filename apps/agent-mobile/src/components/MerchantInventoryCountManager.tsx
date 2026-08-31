import { ActionButton, colors, ContentState, radius, spacing, typography } from "@mansa/mobile-ui";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { AgentSession } from "../api/agent-session";
import type { MerchantCatalogItem } from "../api/merchant-catalog";
import {
  createMerchantInventoryCount,
  listMerchantInventoryBalances,
  listMerchantInventoryCounts,
  listMerchantInventoryLocations,
  recordMerchantInventoryCountLine,
  reviewMerchantInventoryCount,
  validateMerchantInventoryCount,
} from "../api/merchant-inventory";
import type {
  MerchantInventoryBalance,
  MerchantInventoryCount,
  MerchantInventoryCountLine,
  MerchantInventoryLocation,
} from "../api/merchant-inventory";

export function MerchantInventoryCountManager({
  items,
  session,
  onClose,
}: {
  items: MerchantCatalogItem[];
  session: AgentSession;
  onClose: () => void;
}) {
  const [locations, setLocations] = useState<MerchantInventoryLocation[]>([]);
  const [balances, setBalances] = useState<MerchantInventoryBalance[]>([]);
  const [counts, setCounts] = useState<MerchantInventoryCount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [locationId, setLocationId] = useState("");
  const [label, setLabel] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [validationReason, setValidationReason] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [nextLocations, nextBalances, nextCounts] = await Promise.all([
        listMerchantInventoryLocations(session),
        listMerchantInventoryBalances(session),
        listMerchantInventoryCounts(session),
      ]);
      setLocations(nextLocations);
      setBalances(nextBalances);
      setCounts(nextCounts);
      setLocationId((current) =>
        current.length > 0
          ? current
          : (nextLocations.find(({ status }) => status === "ACTIVE")?.id ?? ""),
      );
      setSelectedId(
        (current) =>
          current ??
          nextCounts.find(({ status }) => status === "COUNTING" || status === "REVIEW")?.id ??
          nextCounts[0]?.id ??
          null,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Inventaires indisponibles.");
    } finally {
      setBusy(false);
    }
  }, [session]);

  useEffect(() => {
    void load();
  }, [load]);

  const selected = counts.find(({ id }) => id === selectedId) ?? null;

  const createCount = async () => {
    if (locationId.length === 0 || label.trim().length < 2) {
      setError("Sélectionnez un emplacement et nommez l’inventaire.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createMerchantInventoryCount(session, {
        locationId,
        label: label.trim(),
      });
      setCounts((current) => [created, ...current]);
      setSelectedId(created.id);
      setLabel("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    } finally {
      setBusy(false);
    }
  };

  const saveLine = async (line: MerchantInventoryCountLine) => {
    if (selected === null) return;
    const quantity = quantities[line.id] ?? line.countedQuantity ?? "";
    const reason = (reasons[line.id] ?? line.reason ?? "").trim();
    if (!/^[0-9]+$/.test(quantity)) {
      setError("La quantité comptée doit être un entier positif ou nul.");
      return;
    }
    if (BigInt(quantity) !== BigInt(line.expectedQuantity) && reason.length < 2) {
      setError("Justifiez chaque écart de comptage.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await recordMerchantInventoryCountLine(session, selected.id, line.id, {
        expectedVersion: line.version,
        countedQuantity: quantity,
        ...(reason.length === 0 ? {} : { reason }),
      });
      setCounts((current) =>
        current.map((count) =>
          count.id === selected.id
            ? {
                ...count,
                lines: count.lines.map((entry) => (entry.id === updated.id ? updated : entry)),
              }
            : count,
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Comptage impossible.");
    } finally {
      setBusy(false);
    }
  };

  const review = async () => {
    if (selected === null) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await reviewMerchantInventoryCount(session, selected.id, selected.version);
      setCounts((current) => current.map((count) => (count.id === updated.id ? updated : count)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Revue impossible.");
    } finally {
      setBusy(false);
    }
  };

  const validate = async () => {
    if (selected === null || validationReason.trim().length < 2) {
      setError("Une justification finale est obligatoire.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const updated = await validateMerchantInventoryCount(session, selected.id, {
        expectedVersion: selected.version,
        reason: validationReason.trim(),
      });
      setCounts((current) => current.map((count) => (count.id === updated.id ? updated : count)));
      setValidationReason("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Validation impossible.");
      setBusy(false);
    }
  };

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>
        Inventaire physique
      </Text>
      <Text style={styles.help}>
        Les quantités attendues sont photographiées au lancement. La validation crée uniquement les
        ajustements nécessaires.
      </Text>
      <Text style={styles.label}>Emplacement</Text>
      <View style={styles.wrap}>
        {locations
          .filter(({ status }) => status === "ACTIVE")
          .map((location) => (
            <Choice
              key={location.id}
              label={`${location.name} · ${location.code}`}
              selected={locationId === location.id}
              onPress={() => {
                setLocationId(location.id);
              }}
            />
          ))}
      </View>
      <TextInput
        accessibilityLabel="Nom de l’inventaire"
        onChangeText={setLabel}
        placeholder="Inventaire mensuel"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={label}
      />
      <ActionButton
        accessibilityHint="Lance un inventaire pour l’emplacement sélectionné"
        disabled={busy}
        onPress={() => void createCount()}
      >
        Lancer l’inventaire
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <Text style={styles.label}>Historique</Text>
      <View style={styles.wrap}>
        {counts.map((count) => (
          <Choice
            key={count.id}
            label={`${count.label} · ${count.status}`}
            selected={selectedId === count.id}
            onPress={() => {
              setSelectedId(count.id);
            }}
          />
        ))}
      </View>
      {selected === null ? (
        <ContentState message="Aucun inventaire." state="empty" />
      ) : (
        <View style={styles.section}>
          <Text style={styles.name}>
            {selected.label} · {selected.status}
          </Text>
          {selected.lines.map((line) => {
            const balance = balances.find(({ id }) => id === line.inventoryBalanceId);
            const item = items.find(({ id }) => id === balance?.catalogItemId);
            return (
              <View key={line.id} style={styles.card}>
                <Text style={styles.name}>
                  {item?.name ?? "Produit indisponible"}
                  {balance?.catalogVariantId === null ? "" : " · variante"}
                </Text>
                <Text style={styles.detail}>
                  Attendu {line.expectedQuantity} · compté {line.countedQuantity ?? "—"} · écart{" "}
                  {line.varianceQuantity ?? "—"}
                </Text>
                {selected.status !== "COUNTING" ? null : (
                  <>
                    <TextInput
                      accessibilityLabel={`Quantité comptée pour ${item?.name ?? "le produit"}`}
                      keyboardType="number-pad"
                      onChangeText={(value) => {
                        setQuantities((current) => ({ ...current, [line.id]: value }));
                      }}
                      placeholder="Quantité comptée"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                      value={quantities[line.id] ?? line.countedQuantity ?? ""}
                    />
                    <TextInput
                      accessibilityLabel={`Justification de l’écart pour ${item?.name ?? "le produit"}`}
                      onChangeText={(value) => {
                        setReasons((current) => ({ ...current, [line.id]: value }));
                      }}
                      placeholder="Justification si écart"
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                      value={reasons[line.id] ?? line.reason ?? ""}
                    />
                    <ActionButton
                      accessibilityHint="Enregistre cette ligne de comptage"
                      disabled={busy}
                      onPress={() => void saveLine(line)}
                      variant="secondary"
                    >
                      Enregistrer la ligne
                    </ActionButton>
                  </>
                )}
              </View>
            );
          })}
          {selected.status !== "COUNTING" ? null : (
            <ActionButton
              accessibilityHint="Ferme le comptage et prépare la revue des écarts"
              disabled={
                busy || selected.lines.some(({ countedQuantity }) => countedQuantity === null)
              }
              onPress={() => void review()}
            >
              Passer en revue
            </ActionButton>
          )}
          {selected.status !== "REVIEW" ? null : (
            <>
              <TextInput
                accessibilityLabel="Justification finale de l’inventaire"
                onChangeText={setValidationReason}
                placeholder="Motif de validation"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                value={validationReason}
              />
              <ActionButton
                accessibilityHint="Valide définitivement l’inventaire et applique ses ajustements"
                disabled={busy}
                onPress={() => void validate()}
              >
                Valider l’inventaire
              </ActionButton>
            </>
          )}
        </View>
      )}
      <ActionButton
        accessibilityHint="Actualise les inventaires depuis le serveur"
        disabled={busy}
        onPress={() => void load()}
        variant="secondary"
      >
        Actualiser
      </ActionButton>
      <ActionButton
        accessibilityHint="Ferme la gestion des inventaires physiques"
        disabled={busy}
        onPress={onClose}
        variant="secondary"
      >
        Fermer
      </ActionButton>
    </View>
  );
}

function Choice({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, selected && styles.selected]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.md,
    padding: spacing.lg,
  },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  help: { color: colors.textMuted, lineHeight: 22 },
  label: { color: colors.text, fontWeight: "700" },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.sm,
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.text, fontSize: typography.caption },
  input: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  section: { gap: spacing.md },
  card: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  name: { color: colors.text, fontWeight: "800" },
  detail: { color: colors.textMuted },
});
