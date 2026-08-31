import { ActionButton, colors, ContentState, radius, spacing, typography } from "@mansa/mobile-ui";
import { randomUUID } from "expo-crypto";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { AgentSession } from "../api/agent-session";
import type { MerchantCatalogItem, MerchantCatalogVariant } from "../api/merchant-catalog";
import { listMerchantCatalogVariants } from "../api/merchant-catalog";
import {
  createMerchantInventoryLocation,
  createMerchantInventoryMovement,
  listMerchantInventoryBalances,
  listMerchantInventoryLocations,
  listMerchantInventoryMovements,
} from "../api/merchant-inventory";
import type {
  InventoryBucket,
  InventoryLocationType,
  InventoryMovementType,
  MerchantInventoryBalance,
  MerchantInventoryLocation,
  MerchantInventoryMovement,
} from "../api/merchant-inventory";

const locationTypes: InventoryLocationType[] = [
  "STORE",
  "WAREHOUSE",
  "DEPOT",
  "REGISTER",
  "VEHICLE",
  "ZONE",
  "SHELF",
];
const movementTypes: InventoryMovementType[] = [
  "ENTRY",
  "SALE",
  "RETURN",
  "CORRECTION",
  "LOSS",
  "BREAKAGE",
  "INVENTORY",
];
const buckets: InventoryBucket[] = [
  "AVAILABLE",
  "RESERVED",
  "ON_ORDER",
  "DAMAGED",
  "RETURNED",
  "IN_TRANSFER",
];
const negativeTypes = new Set<InventoryMovementType>([
  "SALE",
  "LOSS",
  "THEFT",
  "BREAKAGE",
  "EXPIRATION",
]);

export function MerchantInventoryManager({
  item,
  session,
  onClose,
}: {
  item: MerchantCatalogItem;
  session: AgentSession;
  onClose: () => void;
}) {
  const [locations, setLocations] = useState<MerchantInventoryLocation[]>([]);
  const [balances, setBalances] = useState<MerchantInventoryBalance[]>([]);
  const [movements, setMovements] = useState<MerchantInventoryMovement[]>([]);
  const [variants, setVariants] = useState<MerchantCatalogVariant[]>([]);
  const [locationId, setLocationId] = useState("");
  const [variantId, setVariantId] = useState<string | undefined>();
  const [locationType, setLocationType] = useState<InventoryLocationType>("STORE");
  const [locationName, setLocationName] = useState("");
  const [locationCode, setLocationCode] = useState("");
  const [movementType, setMovementType] = useState<InventoryMovementType>("ENTRY");
  const [bucket, setBucket] = useState<InventoryBucket>("AVAILABLE");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");
  const [lotReference, setLotReference] = useState("");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const retry = useRef<{ signature: string; key: string } | null>(null);

  const load = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const [nextLocations, nextBalances, nextMovements, nextVariants] = await Promise.all([
        listMerchantInventoryLocations(session),
        listMerchantInventoryBalances(session),
        listMerchantInventoryMovements(session),
        listMerchantCatalogVariants(session, item.id),
      ]);
      setLocations(nextLocations);
      setBalances(nextBalances.filter((balance) => balance.catalogItemId === item.id));
      setMovements(
        nextMovements.filter((movement) => movement.catalogItemId === item.id).slice(0, 20),
      );
      setVariants(nextVariants.filter((variant) => variant.status !== "ARCHIVED"));
      setLocationId((current) =>
        current.length > 0
          ? current
          : (nextLocations.find((location) => location.status === "ACTIVE")?.id ?? ""),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Stock indisponible.");
    } finally {
      setBusy(false);
    }
  }, [item.id, session]);

  useEffect(() => {
    void load();
  }, [load]);

  const addLocation = async () => {
    if (locationName.trim().length < 2 || !/^[A-Za-z0-9._-]{2,80}$/.test(locationCode)) {
      setError("Vérifiez le nom et le code de l’emplacement.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createMerchantInventoryLocation(session, {
        type: locationType,
        name: locationName.trim(),
        code: locationCode,
      });
      setLocations((current) => [...current, created]);
      setLocationId(created.id);
      setLocationName("");
      setLocationCode("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Création impossible.");
    } finally {
      setBusy(false);
    }
  };

  const submitMovement = async () => {
    if (locationId.length === 0 || !/^[1-9][0-9]*$/.test(quantity)) {
      setError("Sélectionnez un emplacement et saisissez une quantité positive.");
      return;
    }
    const balance = balances.find(
      (entry) => entry.locationId === locationId && entry.catalogVariantId === (variantId ?? null),
    );
    const payload = {
      locationId,
      catalogItemId: item.id,
      ...(variantId === undefined ? {} : { catalogVariantId: variantId }),
      type: movementType,
      bucket,
      quantityDelta: `${negativeTypes.has(movementType) ? "-" : ""}${quantity}`,
      ...(balance === undefined ? {} : { expectedVersion: balance.version }),
      ...(reason.trim().length === 0 ? {} : { reason: reason.trim() }),
      ...(lotReference.trim().length === 0 ? {} : { lotReference: lotReference.trim() }),
    };
    const signature = JSON.stringify(payload);
    if (retry.current?.signature !== signature)
      retry.current = { signature, key: `inventory-${randomUUID()}` };
    setBusy(true);
    setError(null);
    try {
      await createMerchantInventoryMovement(session, payload, retry.current.key);
      retry.current = null;
      setQuantity("");
      setReason("");
      setLotReference("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Mouvement impossible.");
      setBusy(false);
    }
  };

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>
        Stock de {item.name}
      </Text>
      <Text style={styles.help}>
        Les quantités sont enregistrées par mouvements traçables. Une erreur doit être corrigée par
        un nouveau mouvement.
      </Text>
      <Text style={styles.label}>Nouvel emplacement</Text>
      <View style={styles.wrap}>
        {locationTypes.map((value) => (
          <Choice
            key={value}
            label={value}
            selected={locationType === value}
            onPress={() => {
              setLocationType(value);
            }}
          />
        ))}
      </View>
      <TextInput
        accessibilityLabel="Nom de l’emplacement"
        onChangeText={setLocationName}
        placeholder="Boutique centrale"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={locationName}
      />
      <TextInput
        accessibilityLabel="Code de l’emplacement"
        autoCapitalize="characters"
        onChangeText={setLocationCode}
        placeholder="BKO-CENTRE"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={locationCode}
      />
      <ActionButton
        accessibilityHint="Crée et sélectionne ce nouvel emplacement de stock"
        disabled={busy}
        onPress={() => void addLocation()}
        variant="secondary"
      >
        Ajouter l’emplacement
      </ActionButton>
      <Text style={styles.label}>Emplacement du mouvement</Text>
      <View style={styles.wrap}>
        {locations
          .filter((location) => location.status === "ACTIVE")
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
      {variants.length === 0 ? null : (
        <>
          <Text style={styles.label}>Variante</Text>
          <View style={styles.wrap}>
            <Choice
              label="Produit principal"
              selected={variantId === undefined}
              onPress={() => {
                setVariantId(undefined);
              }}
            />
            {variants.map((variant) => (
              <Choice
                key={variant.id}
                label={variant.name}
                selected={variantId === variant.id}
                onPress={() => {
                  setVariantId(variant.id);
                }}
              />
            ))}
          </View>
        </>
      )}
      <Text style={styles.label}>Type de mouvement</Text>
      <View style={styles.wrap}>
        {movementTypes.map((value) => (
          <Choice
            key={value}
            label={value}
            selected={movementType === value}
            onPress={() => {
              setMovementType(value);
            }}
          />
        ))}
      </View>
      <Text style={styles.label}>Catégorie de quantité</Text>
      <View style={styles.wrap}>
        {buckets.map((value) => (
          <Choice
            key={value}
            label={value}
            selected={bucket === value}
            onPress={() => {
              setBucket(value);
            }}
          />
        ))}
      </View>
      <TextInput
        accessibilityLabel="Quantité du mouvement"
        keyboardType="number-pad"
        onChangeText={setQuantity}
        placeholder="Quantité"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={quantity}
      />
      <TextInput
        accessibilityLabel="Justification du mouvement"
        onChangeText={setReason}
        placeholder="Justification obligatoire pour correction ou perte"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={reason}
      />
      <TextInput
        accessibilityLabel="Référence du lot"
        onChangeText={setLotReference}
        placeholder="Lot facultatif"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={lotReference}
      />
      <ActionButton
        accessibilityHint="Enregistre ce mouvement dans le journal de stock"
        disabled={busy}
        onPress={() => void submitMovement()}
      >
        {busy ? "Enregistrement…" : "Enregistrer le mouvement"}
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      <Text style={styles.label}>Niveaux actuels</Text>
      {balances.length === 0 ? (
        <ContentState message="Aucun stock enregistré." state="empty" />
      ) : (
        balances.map((balance) => (
          <View key={balance.id} style={styles.card}>
            <Text style={styles.name}>
              {locations.find((location) => location.id === balance.locationId)?.name ??
                "Emplacement indisponible"}
              {balance.catalogVariantId === null
                ? ""
                : ` · ${variants.find((variant) => variant.id === balance.catalogVariantId)?.name ?? "Variante"}`}
            </Text>
            <Text style={styles.detail}>
              Disponible {balance.availableQuantity} · Réservé {balance.reservedQuantity} · Commandé{" "}
              {balance.onOrderQuantity}
            </Text>
            <Text style={styles.detail}>
              Endommagé {balance.damagedQuantity} · Retourné {balance.returnedQuantity} · Transfert{" "}
              {balance.inTransferQuantity}
            </Text>
          </View>
        ))
      )}
      <Text style={styles.label}>Derniers mouvements</Text>
      {movements.map((movement) => (
        <View key={movement.id} style={styles.card}>
          <Text style={styles.name}>
            {movement.type} · {movement.quantityDelta}
          </Text>
          <Text style={styles.detail}>
            {movement.bucket} · après mouvement {movement.quantityAfter}
            {movement.reason === null ? "" : ` · ${movement.reason}`}
          </Text>
        </View>
      ))}
      <ActionButton
        accessibilityHint="Ferme la gestion du stock"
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
