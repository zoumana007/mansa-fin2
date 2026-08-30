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
import { StyleSheet, Text, TextInput, View } from "react-native";
import type { AgentSession } from "../api/agent-session";
import {
  createMerchantCatalogVariant,
  listMerchantCatalogVariants,
  updateMerchantCatalogVariant,
} from "../api/merchant-catalog";
import type { MerchantCatalogItem, MerchantCatalogVariant } from "../api/merchant-catalog";

export function MerchantVariantManager({
  item,
  session,
  onClose,
}: {
  item: MerchantCatalogItem;
  session: AgentSession;
  onClose: () => void;
}) {
  const [variants, setVariants] = useState<MerchantCatalogVariant[]>([]);
  const [editing, setEditing] = useState<MerchantCatalogVariant | null>(null);
  const [name, setName] = useState("");
  const [attributeName, setAttributeName] = useState("");
  const [attributeValue, setAttributeValue] = useState("");
  const [priceAmount, setPriceAmount] = useState(item.priceAmount);
  const [sku, setSku] = useState("");
  const [barcode, setBarcode] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setVariants(await listMerchantCatalogVariants(session, item.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Variantes indisponibles.");
    } finally {
      setBusy(false);
    }
  }, [item.id, session]);
  useEffect(() => {
    void load();
  }, [load]);

  const reset = () => {
    setEditing(null);
    setName("");
    setAttributeName("");
    setAttributeValue("");
    setPriceAmount(item.priceAmount);
    setSku("");
    setBarcode("");
  };
  const submit = async () => {
    if (
      name.trim().length < 2 ||
      attributeName.trim().length === 0 ||
      attributeValue.trim().length === 0 ||
      !/^\d+$/.test(priceAmount)
    ) {
      setError("Saisissez le nom, un attribut et un prix valide.");
      return;
    }
    setBusy(true);
    setError(null);
    const attributes = {
      ...(editing?.attributes ?? {}),
      [attributeName.trim()]: attributeValue.trim(),
    };
    try {
      const saved =
        editing === null
          ? await createMerchantCatalogVariant(session, item.id, {
              name: name.trim(),
              attributes,
              priceAmount,
              currencyCode: item.currencyCode,
              ...(sku.trim() === "" ? {} : { sku: sku.trim() }),
              ...(barcode.trim() === "" ? {} : { barcode: barcode.trim() }),
            })
          : await updateMerchantCatalogVariant(session, editing.id, {
              expectedVersion: editing.version,
              name: name.trim(),
              attributes,
              priceAmount,
              ...(sku.trim() === "" ? {} : { sku: sku.trim() }),
              ...(barcode.trim() === "" ? {} : { barcode: barcode.trim() }),
            });
      setVariants((current) =>
        editing === null
          ? [saved, ...current]
          : current.map((variant) => (variant.id === saved.id ? saved : variant)),
      );
      reset();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Enregistrement impossible.");
    } finally {
      setBusy(false);
    }
  };
  const changeStatus = async (variant: MerchantCatalogVariant, status: "ACTIVE" | "ARCHIVED") => {
    setBusy(true);
    setError(null);
    try {
      const saved = await updateMerchantCatalogVariant(session, variant.id, {
        expectedVersion: variant.version,
        status,
      });
      setVariants((current) => current.map((entry) => (entry.id === saved.id ? saved : entry)));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mise à jour impossible.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>
        Variantes de {item.name}
      </Text>
      <TextInput
        accessibilityLabel="Nom de la variante"
        onChangeText={setName}
        placeholder="Ex. T-shirt bleu M"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={name}
      />
      <TextInput
        accessibilityLabel="Nom de l’attribut"
        onChangeText={setAttributeName}
        placeholder="Ex. Taille"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={attributeName}
      />
      <TextInput
        accessibilityLabel="Valeur de l’attribut"
        onChangeText={setAttributeValue}
        placeholder="Ex. M"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={attributeValue}
      />
      <TextInput
        accessibilityLabel="Prix de la variante"
        keyboardType="number-pad"
        onChangeText={setPriceAmount}
        placeholder="Prix"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={priceAmount}
      />
      <TextInput
        accessibilityLabel="SKU de la variante"
        onChangeText={setSku}
        placeholder="SKU facultatif"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={sku}
      />
      <TextInput
        accessibilityLabel="Code-barres de la variante"
        onChangeText={setBarcode}
        placeholder="Code-barres facultatif"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={barcode}
      />
      <ActionButton
        accessibilityHint="Enregistre la variante de cet article"
        disabled={busy}
        onPress={() => void submit()}
      >
        {busy
          ? "Enregistrement…"
          : editing === null
            ? "Ajouter la variante"
            : "Enregistrer la variante"}
      </ActionButton>
      {editing === null ? null : (
        <ActionButton
          accessibilityHint="Annule la modification de variante"
          disabled={busy}
          onPress={reset}
          variant="secondary"
        >
          Annuler
        </ActionButton>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      {variants.map((variant) => (
        <View key={variant.id} style={styles.card}>
          <Text style={styles.name}>
            {variant.name} · {variant.status === "DRAFT" ? "Brouillon" : variant.status}
          </Text>
          <Text style={styles.detail}>
            {Object.entries(variant.attributes)
              .map(([key, value]) => `${key}: ${value}`)
              .join(" · ")}
          </Text>
          <Text style={styles.detail}>
            {formatMinorAmount(variant.priceAmount, variant.currencyCode)}
            {variant.sku === null ? "" : ` · SKU ${variant.sku}`}
          </Text>
          {variant.status === "ARCHIVED" ? null : (
            <View style={styles.actions}>
              <ActionButton
                accessibilityHint={`Modifie ${variant.name}`}
                disabled={busy}
                onPress={() => {
                  setEditing(variant);
                  setName(variant.name);
                  const [attribute] = Object.entries(variant.attributes);
                  setAttributeName(attribute?.[0] ?? "");
                  setAttributeValue(attribute?.[1] ?? "");
                  setPriceAmount(variant.priceAmount);
                  setSku(variant.sku ?? "");
                  setBarcode(variant.barcode ?? "");
                }}
                variant="secondary"
              >
                Modifier
              </ActionButton>
              {variant.status === "DRAFT" ? (
                <ActionButton
                  accessibilityHint={`Active ${variant.name}`}
                  disabled={busy}
                  onPress={() => void changeStatus(variant, "ACTIVE")}
                >
                  Activer
                </ActionButton>
              ) : null}
              <ActionButton
                accessibilityHint={`Archive ${variant.name}`}
                disabled={busy}
                onPress={() => void changeStatus(variant, "ARCHIVED")}
                variant="secondary"
              >
                Archiver
              </ActionButton>
            </View>
          )}
        </View>
      ))}
      <ActionButton
        accessibilityHint="Ferme la gestion des variantes"
        disabled={busy}
        onPress={onClose}
        variant="secondary"
      >
        Fermer les variantes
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
