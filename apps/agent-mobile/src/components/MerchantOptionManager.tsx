import {
  ActionButton,
  colors,
  ContentState,
  formatMinorAmount,
  radius,
  spacing,
  typography,
} from "@mansa/mobile-ui";
import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { AgentSession } from "../api/agent-session";
import {
  createMerchantCatalogOption,
  listMerchantCatalogOptions,
  updateMerchantCatalogOption,
} from "../api/merchant-catalog";
import type {
  CatalogOptionInputType,
  MerchantCatalogItem,
  MerchantCatalogOption,
} from "../api/merchant-catalog";

const inputTypes: CatalogOptionInputType[] = [
  "BOOLEAN",
  "SINGLE_SELECT",
  "MULTI_SELECT",
  "TEXT",
  "NUMBER",
];
export function MerchantOptionManager({
  item,
  session,
  onClose,
}: {
  item: MerchantCatalogItem;
  session: AgentSession;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<MerchantCatalogOption[]>([]);
  const [editing, setEditing] = useState<MerchantCatalogOption | null>(null);
  const [kind, setKind] = useState<"OPTION" | "SUPPLEMENT">("OPTION");
  const [inputType, setInputType] = useState<CatalogOptionInputType>("BOOLEAN");
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [values, setValues] = useState("");
  const [price, setPrice] = useState("0");
  const [duration, setDuration] = useState("0");
  const [required, setRequired] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setOptions(await listMerchantCatalogOptions(session, item.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Options indisponibles.");
    } finally {
      setBusy(false);
    }
  }, [item.id, session]);
  useEffect(() => {
    void load();
  }, [load]);
  const reset = () => {
    setEditing(null);
    setKind("OPTION");
    setInputType("BOOLEAN");
    setKey("");
    setLabel("");
    setValues("");
    setPrice("0");
    setDuration("0");
    setRequired(false);
  };
  const parsedValues = values
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const submit = async () => {
    if (
      label.trim().length < 2 ||
      (editing === null && !/^[a-z][a-z0-9_]{1,79}$/.test(key)) ||
      !/^\d+$/.test(price) ||
      !/^\d+$/.test(duration)
    ) {
      setError("Vérifiez le libellé, la clé, le prix et la durée.");
      return;
    }
    if (
      (inputType === "SINGLE_SELECT" || inputType === "MULTI_SELECT") &&
      parsedValues.length === 0
    ) {
      setError("Ajoutez au moins une valeur de choix.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const saved =
        editing === null
          ? await createMerchantCatalogOption(session, item.id, {
              kind,
              inputType,
              key,
              label: label.trim(),
              required,
              ...(inputType === "SINGLE_SELECT" || inputType === "MULTI_SELECT"
                ? { values: parsedValues }
                : {}),
              displayOrder: options.length,
              additionalPriceAmount: price,
              additionalDurationMinutes: Number(duration),
            })
          : await updateMerchantCatalogOption(session, editing.id, {
              expectedVersion: editing.version,
              label: label.trim(),
              required,
              ...(editing.inputType === "SINGLE_SELECT" || editing.inputType === "MULTI_SELECT"
                ? { values: parsedValues }
                : {}),
              additionalPriceAmount: price,
              additionalDurationMinutes: Number(duration),
            });
      setOptions((current) =>
        editing === null
          ? [...current, saved]
          : current.map((option) => (option.id === saved.id ? saved : option)),
      );
      reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };
  const changeStatus = async (option: MerchantCatalogOption, status: "ACTIVE" | "ARCHIVED") => {
    setBusy(true);
    setError(null);
    try {
      const saved = await updateMerchantCatalogOption(session, option.id, {
        expectedVersion: option.version,
        status,
      });
      setOptions((current) => current.map((entry) => (entry.id === saved.id ? saved : entry)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mise à jour impossible.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>
        Options de {item.name}
      </Text>
      {editing === null ? (
        <>
          <View style={styles.row}>
            {(["OPTION", "SUPPLEMENT"] as const).map((value) => (
              <Pressable
                accessibilityRole="button"
                key={value}
                onPress={() => {
                  setKind(value);
                }}
                style={[styles.chip, kind === value && styles.selected]}
              >
                <Text style={styles.chipText}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            {inputTypes.map((value) => (
              <Pressable
                accessibilityRole="button"
                key={value}
                onPress={() => {
                  setInputType(value);
                }}
                style={[styles.chip, inputType === value && styles.selected]}
              >
                <Text style={styles.chipText}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput
            accessibilityLabel="Clé stable"
            autoCapitalize="none"
            onChangeText={setKey}
            placeholder="ex. cuisson"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={key}
          />
        </>
      ) : null}
      <TextInput
        accessibilityLabel="Libellé de l’option"
        onChangeText={setLabel}
        placeholder="Libellé"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={label}
      />
      {(editing?.inputType ?? inputType) === "SINGLE_SELECT" ||
      (editing?.inputType ?? inputType) === "MULTI_SELECT" ? (
        <TextInput
          accessibilityLabel="Valeurs séparées par des virgules"
          onChangeText={setValues}
          placeholder="Petit, Moyen, Grand"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={values}
        />
      ) : null}
      <TextInput
        accessibilityLabel="Prix additionnel"
        keyboardType="number-pad"
        onChangeText={setPrice}
        placeholder="0"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={price}
      />
      <TextInput
        accessibilityLabel="Durée additionnelle en minutes"
        keyboardType="number-pad"
        onChangeText={setDuration}
        placeholder="0"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={duration}
      />
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: required }}
        onPress={() => {
          setRequired((value) => !value);
        }}
        style={styles.chip}
      >
        <Text style={styles.chipText}>{required ? "Obligatoire ✓" : "Facultatif"}</Text>
      </Pressable>
      <ActionButton
        accessibilityHint="Enregistre cette option"
        disabled={busy}
        onPress={() => void submit()}
      >
        {busy ? "Enregistrement…" : editing === null ? "Ajouter l’option" : "Enregistrer"}
      </ActionButton>
      {editing === null ? null : (
        <ActionButton
          accessibilityHint="Annule la modification"
          disabled={busy}
          onPress={reset}
          variant="secondary"
        >
          Annuler
        </ActionButton>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      {options.map((option) => (
        <View key={option.id} style={styles.card}>
          <Text style={styles.name}>
            {option.label} · {option.kind} · {option.status}
          </Text>
          <Text style={styles.detail}>
            {option.inputType}
            {option.values === null ? "" : ` · ${option.values.join(", ")}`} · +
            {formatMinorAmount(option.additionalPriceAmount, item.currencyCode)} · +
            {option.additionalDurationMinutes} min
          </Text>
          {option.status === "ARCHIVED" ? null : (
            <View style={styles.actions}>
              <ActionButton
                accessibilityHint={`Modifie ${option.label}`}
                disabled={busy}
                onPress={() => {
                  setEditing(option);
                  setKind(option.kind);
                  setInputType(option.inputType);
                  setKey(option.key);
                  setLabel(option.label);
                  setValues(option.values?.join(", ") ?? "");
                  setPrice(option.additionalPriceAmount);
                  setDuration(String(option.additionalDurationMinutes));
                  setRequired(option.required);
                }}
                variant="secondary"
              >
                Modifier
              </ActionButton>
              {option.status === "DRAFT" ? (
                <ActionButton
                  accessibilityHint={`Active ${option.label}`}
                  disabled={busy}
                  onPress={() => void changeStatus(option, "ACTIVE")}
                >
                  Activer
                </ActionButton>
              ) : null}
              <ActionButton
                accessibilityHint={`Archive ${option.label}`}
                disabled={busy}
                onPress={() => void changeStatus(option, "ARCHIVED")}
                variant="secondary"
              >
                Archiver
              </ActionButton>
            </View>
          )}
        </View>
      ))}
      <ActionButton
        accessibilityHint="Ferme la gestion des options"
        disabled={busy}
        onPress={onClose}
        variant="secondary"
      >
        Fermer
      </ActionButton>
    </View>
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
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.sm,
  },
  selected: { backgroundColor: colors.primary },
  chipText: { color: colors.text, fontSize: typography.caption },
  input: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  card: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  name: { color: colors.text, fontWeight: "800" },
  detail: { color: colors.textMuted },
  actions: { gap: spacing.sm },
});
