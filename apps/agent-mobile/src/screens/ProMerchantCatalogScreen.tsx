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
import {
  createMerchantCatalogItem,
  createMerchantCatalogCategory,
  listMerchantCatalog,
  listMerchantCatalogCategories,
  updateMerchantCatalogItem,
} from "../api/merchant-catalog";
import type {
  CatalogItemType,
  MerchantCatalogCategory,
  MerchantCatalogItem,
} from "../api/merchant-catalog";
import { MerchantVariantManager } from "../components/MerchantVariantManager";
import { MerchantOptionManager } from "../components/MerchantOptionManager";
import { MerchantInventoryManager } from "../components/MerchantInventoryManager";
import { MerchantInventoryCountManager } from "../components/MerchantInventoryCountManager";

const types: { label: string; value: CatalogItemType }[] = [
  { label: "Produit", value: "PRODUCT" },
  { label: "Service", value: "SERVICE" },
  { label: "Forfait", value: "PACKAGE" },
  { label: "Autre", value: "OTHER" },
];

export function ProMerchantCatalogScreen({ connectionState, session }: AgentRuntime) {
  const [items, setItems] = useState<MerchantCatalogItem[]>([]);
  const [categories, setCategories] = useState<MerchantCatalogCategory[]>([]);
  const [categoryId, setCategoryId] = useState<string | undefined>();
  const [categoryName, setCategoryName] = useState("");
  const [type, setType] = useState<CatalogItemType>("PRODUCT");
  const [name, setName] = useState("");
  const [priceAmount, setPriceAmount] = useState("");
  const [sku, setSku] = useState("");
  const [description, setDescription] = useState("");
  const [barcode, setBarcode] = useState("");
  const [unit, setUnit] = useState("unité");
  const [editing, setEditing] = useState<MerchantCatalogItem | null>(null);
  const [variantItem, setVariantItem] = useState<MerchantCatalogItem | null>(null);
  const [optionItem, setOptionItem] = useState<MerchantCatalogItem | null>(null);
  const [inventoryItem, setInventoryItem] = useState<MerchantCatalogItem | null>(null);
  const [inventoryCountOpen, setInventoryCountOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const merchant = session.merchant;

  const load = useCallback(async () => {
    if (connectionState !== "online" || merchant === undefined) return;
    setLoading(true);
    setError(null);
    try {
      const [nextItems, nextCategories] = await Promise.all([
        listMerchantCatalog(session),
        listMerchantCatalogCategories(session),
      ]);
      setItems(nextItems);
      setCategories(nextCategories);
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

  const resetForm = () => {
    setEditing(null);
    setType("PRODUCT");
    setName("");
    setPriceAmount("");
    setSku("");
    setDescription("");
    setBarcode("");
    setCategoryId(undefined);
    setUnit("unité");
  };

  const submit = async () => {
    if (name.trim().length < 2 || !/^\d+$/.test(priceAmount) || unit.trim().length === 0) {
      setError("Saisissez un nom, un prix valide et une unité.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const saved =
        editing === null
          ? await createMerchantCatalogItem(session, {
              type,
              name: name.trim(),
              priceAmount,
              currencyCode: merchant.currencyCode,
              unit: unit.trim(),
              ...(sku.trim().length === 0 ? {} : { sku: sku.trim() }),
              ...(description.trim().length === 0 ? {} : { description: description.trim() }),
              ...(barcode.trim().length === 0 ? {} : { barcode: barcode.trim() }),
              ...(categoryId === undefined ? {} : { categoryId }),
            })
          : await updateMerchantCatalogItem(session, editing.id, {
              expectedVersion: editing.version,
              type,
              name: name.trim(),
              priceAmount,
              unit: unit.trim(),
              ...(sku.trim().length === 0 ? {} : { sku: sku.trim() }),
              ...(description.trim().length === 0 ? {} : { description: description.trim() }),
              ...(barcode.trim().length === 0 ? {} : { barcode: barcode.trim() }),
              ...(categoryId === undefined ? {} : { categoryId }),
            });
      setItems((current) =>
        editing === null
          ? [saved, ...current]
          : current.map((item) => (item.id === saved.id ? saved : item)),
      );
      resetForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    } finally {
      setCreating(false);
    }
  };

  const addCategory = async () => {
    if (categoryName.trim().length < 2) {
      setError("Saisissez un nom de catégorie.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await createMerchantCatalogCategory(session, categoryName.trim());
      setCategories((current) => [...current, created]);
      setCategoryId(created.id);
      setCategoryName("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création de catégorie impossible.");
    } finally {
      setCreating(false);
    }
  };

  const changeStatus = async (item: MerchantCatalogItem, status: "ACTIVE" | "ARCHIVED") => {
    setCreating(true);
    setError(null);
    try {
      const updated = await updateMerchantCatalogItem(session, item.id, {
        expectedVersion: item.version,
        status,
      });
      setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
      if (editing?.id === updated.id) resetForm();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mise à jour impossible.");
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
        {editing === null
          ? `Créez les produits et services de ${merchant.tradeName}. Les nouveaux éléments restent en brouillon.`
          : `Modification de ${editing.name}.`}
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
      <Text style={styles.label}>Catégorie</Text>
      <View style={styles.types}>
        {categories
          .filter((category) => category.status === "ACTIVE")
          .map((category) => (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: categoryId === category.id }}
              key={category.id}
              onPress={() => {
                setCategoryId(category.id);
              }}
              style={[styles.type, categoryId === category.id && styles.selectedType]}
            >
              <Text
                style={[styles.typeText, categoryId === category.id && styles.selectedTypeText]}
              >
                {category.name}
              </Text>
            </Pressable>
          ))}
      </View>
      <TextInput
        accessibilityLabel="Nouvelle catégorie"
        onChangeText={setCategoryName}
        placeholder="Nouvelle catégorie"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={categoryName}
      />
      <ActionButton
        accessibilityHint="Crée et sélectionne une catégorie du catalogue"
        disabled={creating}
        onPress={() => void addCategory()}
        variant="secondary"
      >
        Ajouter la catégorie
      </ActionButton>
      <TextInput
        accessibilityLabel="Description facultative"
        multiline
        onChangeText={setDescription}
        placeholder="Description facultative"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, styles.multilineInput]}
        value={description}
      />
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
      <TextInput
        accessibilityLabel="Code-barres facultatif"
        autoCapitalize="none"
        onChangeText={setBarcode}
        placeholder="Code-barres facultatif"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={barcode}
      />
      <ActionButton
        accessibilityHint="Ajoute cet élément comme brouillon au catalogue du commerce"
        disabled={creating}
        onPress={() => void submit()}
      >
        {creating ? "Enregistrement…" : editing === null ? "Ajouter au catalogue" : "Enregistrer"}
      </ActionButton>
      {editing === null ? null : (
        <ActionButton
          accessibilityHint="Abandonne les changements et réinitialise le formulaire"
          disabled={creating}
          onPress={resetForm}
          variant="secondary"
        >
          Annuler la modification
        </ActionButton>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
      {variantItem === null ? null : (
        <MerchantVariantManager
          item={variantItem}
          onClose={() => {
            setVariantItem(null);
          }}
          session={session}
        />
      )}
      {optionItem === null ? null : (
        <MerchantOptionManager
          item={optionItem}
          onClose={() => {
            setOptionItem(null);
          }}
          session={session}
        />
      )}
      {inventoryItem === null ? null : (
        <MerchantInventoryManager
          item={inventoryItem}
          onClose={() => {
            setInventoryItem(null);
          }}
          session={session}
        />
      )}
      <ActionButton
        accessibilityHint="Ouvre les sessions de comptage physique de tous les produits"
        disabled={creating}
        onPress={() => {
          setInventoryCountOpen(true);
        }}
        variant="secondary"
      >
        Inventaire physique
      </ActionButton>
      {inventoryCountOpen ? (
        <MerchantInventoryCountManager
          items={items}
          onClose={() => {
            setInventoryCountOpen(false);
          }}
          session={session}
        />
      ) : null}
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
              {item.barcode === null ? "" : ` · Code-barres ${item.barcode}`}
            </Text>
            {item.categoryId === null ? null : (
              <Text style={styles.reference}>
                Catégorie :{" "}
                {categories.find((category) => category.id === item.categoryId)?.name ??
                  "Indisponible"}
              </Text>
            )}
            {item.description === null ? null : (
              <Text style={styles.description}>{item.description}</Text>
            )}
            {item.status === "ARCHIVED" ? null : (
              <View style={styles.actions}>
                <ActionButton
                  accessibilityHint={`Ouvre les variantes de ${item.name}`}
                  disabled={creating}
                  onPress={() => {
                    setVariantItem(item);
                  }}
                  variant="secondary"
                >
                  Gérer les variantes
                </ActionButton>
                <ActionButton
                  accessibilityHint={`Ouvre les options de ${item.name}`}
                  disabled={creating}
                  onPress={() => {
                    setOptionItem(item);
                  }}
                  variant="secondary"
                >
                  Gérer les options
                </ActionButton>
                {item.type !== "PRODUCT" ? null : (
                  <ActionButton
                    accessibilityHint={`Ouvre le stock de ${item.name}`}
                    disabled={creating}
                    onPress={() => {
                      setInventoryItem(item);
                    }}
                    variant="secondary"
                  >
                    Gérer le stock
                  </ActionButton>
                )}
                <ActionButton
                  accessibilityHint={`Charge ${item.name} dans le formulaire de modification`}
                  disabled={creating}
                  onPress={() => {
                    setEditing(item);
                    setType(item.type);
                    setName(item.name);
                    setPriceAmount(item.priceAmount);
                    setSku(item.sku ?? "");
                    setDescription(item.description ?? "");
                    setBarcode(item.barcode ?? "");
                    setCategoryId(item.categoryId ?? undefined);
                    setUnit(item.unit);
                  }}
                  variant="secondary"
                >
                  Modifier
                </ActionButton>
                {item.status === "DRAFT" ? (
                  <ActionButton
                    accessibilityHint={`Rend ${item.name} actif dans le catalogue`}
                    disabled={creating}
                    onPress={() => void changeStatus(item, "ACTIVE")}
                  >
                    Activer
                  </ActionButton>
                ) : null}
                <ActionButton
                  accessibilityHint={`Retire ${item.name} du catalogue actif`}
                  disabled={creating}
                  onPress={() => void changeStatus(item, "ARCHIVED")}
                  variant="secondary"
                >
                  Archiver
                </ActionButton>
              </View>
            )}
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
  label: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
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
  multilineInput: { minHeight: 88, textAlignVertical: "top" },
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
  description: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  actions: { gap: spacing.sm },
});
