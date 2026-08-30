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
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { AgentRuntime } from "../api/agent-session";
import { createMerchantCatalogItem, listMerchantCatalog } from "../api/merchant-catalog";
import type { CatalogItemType, MerchantCatalogItem } from "../api/merchant-catalog";

const types: { label: string; value: CatalogItemType }[] = [
  { label: "Produit", value: "PRODUCT" },
  { label: "Service", value: "SERVICE" },
  { label: "Forfait", value: "PACKAGE" },
  { label: "Autre", value: "OTHER" },
];

export function ProMerchantCatalogScreen({ connectionState, session }: AgentRuntime) {
  const [items, setItems] = useState<MerchantCatalogItem[]>([]);
  const [type, setType] = useState<CatalogItemType>("PRODUCT");
  const [name, setName] = useState("");
  const [priceAmount, setPriceAmount] = useState("");
  const [sku, setSku] = useState("");
  const [unit, setUnit] = useState("unité");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const merchant = session.merchant;

  const load = useCallback(async () => {
    if (connectionState !== "online" || merchant === undefined) return;
    setLoading(true);
    setError(null);
    try {
      setItems(await listMerchantCatalog(session));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Catalogue indisponible.");
    } finally {
      setLoading(false);
    }
  }, [connectionState, merchant, session]);

  useEffect(() => {
    void load();
  }, [load]);

  if (connectionState !== "online")
    return <ContentState message="Le catalogue exige une connexion active." state="empty" />;
  if (merchant?.status !== "ACTIVE" || merchant.kybStatus !== "APPROVED")
    return <ContentState message="Un commerce actif avec KYB approuvé est requis." state="error" />;

  const create = async () => {
    if (name.trim().length < 2 || !/^\d+$/.test(priceAmount) || unit.trim().length === 0) {
      setError("Saisissez un nom, un prix valide et une unité.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await createMerchantCatalogItem(session, {
        type,
        name: name.trim(),
        priceAmount,
        currencyCode: merchant.currencyCode,
        unit: unit.trim(),
        ...(sku.trim().length === 0 ? {} : { sku: sku.trim() }),
      });
      setItems((current) => [created, ...current]);
      setName("");
      setPriceAmount("");
      setSku("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <Text accessibilityRole="header" style={styles.title}>
        Catalogue
      </Text>
      <Text style={styles.body}>
        Créez les produits et services de {merchant.tradeName}. Les nouveaux éléments restent en
        brouillon.
      </Text>
      <View style={styles.types}>
        {types.map((item) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: type === item.value }}
            key={item.value}
            onPress={() => {
              setType(item.value);
            }}
            style={[styles.type, type === item.value && styles.selectedType]}
          >
            <Text style={[styles.typeText, type === item.value && styles.selectedTypeText]}>
              {item.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        accessibilityLabel="Nom de l’élément"
        onChangeText={setName}
        placeholder="Nom"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={name}
      />
      <TextInput
        accessibilityLabel={`Prix en unité minimale de ${merchant.currencyCode}`}
        keyboardType="number-pad"
        onChangeText={setPriceAmount}
        placeholder="Prix"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={priceAmount}
      />
      <TextInput
        accessibilityLabel="Unité de vente"
        onChangeText={setUnit}
        placeholder="unité"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={unit}
      />
      <TextInput
        accessibilityLabel="SKU facultatif"
        autoCapitalize="characters"
        onChangeText={setSku}
        placeholder="SKU facultatif"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={sku}
      />
      <ActionButton
        accessibilityHint="Ajoute cet élément comme brouillon au catalogue du commerce"
        disabled={creating}
        onPress={() => void create()}
      >
        {creating ? "Création…" : "Ajouter au catalogue"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <Text accessibilityRole="header" style={styles.heading}>
        Éléments récents
      </Text>
      <ActionButton
        accessibilityHint="Recharge le catalogue depuis le serveur"
        disabled={loading}
        onPress={() => void load()}
        variant="secondary"
      >
        {loading ? "Actualisation…" : "Actualiser"}
      </ActionButton>
      {loading && items.length === 0 ? (
        <ContentState message="Chargement du catalogue…" state="loading" />
      ) : items.length === 0 ? (
        <ContentState message="Votre catalogue est vide." state="empty" />
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.itemName}>{item.name}</Text>
              <Text style={styles.status}>
                {item.status === "DRAFT" ? "Brouillon" : item.status}
              </Text>
            </View>
            <Text style={styles.price}>
              {formatMinorAmount(item.priceAmount, item.currencyCode)} / {item.unit}
            </Text>
            <Text style={styles.reference}>
              {item.type}
              {item.sku === null ? "" : ` · SKU ${item.sku}`}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  types: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  type: {
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  selectedType: { backgroundColor: colors.primary, borderColor: colors.primary },
  typeText: { color: colors.textMuted, fontSize: typography.caption },
  selectedTypeText: { color: colors.primaryText, fontWeight: "800" },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  row: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  itemName: { color: colors.text, flexShrink: 1, fontSize: typography.heading, fontWeight: "800" },
  status: { color: colors.primary, fontSize: typography.caption, fontWeight: "800" },
  price: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  reference: { color: colors.textMuted, fontSize: typography.caption },
});
