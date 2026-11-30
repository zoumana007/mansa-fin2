import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  archiveClientAddress,
  createClientAddress,
  getClientAddressMode,
  listClientAddresses,
  removeClientAddressLocation,
  updateClientAddress,
  type ClientAddress,
  type ClientAddressInput,
  type ClientAddressMode,
} from "../api/addresses";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { ControlledMap } from "../maps/ControlledMap";

const theme = clientSpaceThemes.home;
const emptyAddress: ClientAddressInput = {
  label: "Domicile",
  recipientName: "",
  line1: null,
  line2: null,
  city: "",
  region: null,
  postalCode: null,
  neighborhood: null,
  landmark: null,
  contactPhone: null,
  deliveryInstructions: null,
  pickupPointLabel: null,
  countryCode: "ML",
  isDelivery: false,
};

export function AddressesScreen({
  connectionState,
  onBack,
  session,
}: ClientRuntime & { onBack: () => void }) {
  const [addresses, setAddresses] = useState<ClientAddress[] | null>(null);
  const [draft, setDraft] = useState<ClientAddressInput>(emptyAddress);
  const [adding, setAdding] = useState(false);
  const [editingAddress, setEditingAddress] = useState<ClientAddress | null>(null);
  const [addressMode, setAddressMode] = useState<ClientAddressMode | null>(null);
  const [overviewMode, setOverviewMode] = useState<ClientAddressMode | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<{
    latitude: number;
    longitude: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setError(null);
    try {
      setAddresses(await listClientAddresses(session));
    } catch (caught) {
      setAddresses(null);
      setError(caught instanceof Error ? caught.message : "Les adresses sont indisponibles.");
    }
  }, [connectionState, session]);

  useEffect(() => void load(), [load]);

  useEffect(() => {
    const countryCode = addresses?.find((address) => address.locationPoint !== null)?.countryCode;
    if (session === null || connectionState !== "online" || countryCode === undefined) {
      setOverviewMode(null);
      return;
    }
    let cancelled = false;
    void getClientAddressMode(session, countryCode)
      .then((mode) => {
        if (!cancelled) setOverviewMode(mode);
      })
      .catch(() => {
        if (!cancelled) setOverviewMode(null);
      });
    return () => {
      cancelled = true;
    };
  }, [addresses, connectionState, session]);

  useEffect(() => {
    if (session === null || connectionState !== "online" || !adding) return;
    let cancelled = false;
    void getClientAddressMode(session, draft.countryCode)
      .then((mode) => {
        if (!cancelled) setAddressMode(mode);
      })
      .catch(() => {
        if (!cancelled) setAddressMode(null);
      });
    return () => {
      cancelled = true;
    };
  }, [adding, connectionState, draft.countryCode, session]);

  const save = async () => {
    if (session === null || saving) return;
    if (!draft.recipientName.trim() || !draft.city.trim()) {
      setError("Le destinataire et la ville sont obligatoires.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const input = {
        ...draft,
        label: draft.label.trim() || "Adresse",
        countryCode: draft.countryCode.trim().toUpperCase(),
        ...(selectedPoint === null ? {} : { location: selectedPoint }),
      };
      if (editingAddress === null) {
        await createClientAddress(session, input);
      } else {
        await updateClientAddress(session, editingAddress.id, input);
      }
      setDraft(emptyAddress);
      setSelectedPoint(null);
      setEditingAddress(null);
      setAdding(false);
      await load();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "L’adresse ne peut pas être enregistrée.",
      );
    } finally {
      setSaving(false);
    }
  };

  const makeDelivery = async (address: ClientAddress) => {
    if (session === null || saving) return;
    setSaving(true);
    setError(null);
    try {
      await updateClientAddress(session, address.id, { isDelivery: true });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible de définir cette adresse.");
    } finally {
      setSaving(false);
    }
  };

  const archive = async (address: ClientAddress) => {
    if (session === null || saving) return;
    setSaving(true);
    setError(null);
    try {
      await archiveClientAddress(session, address.id);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible d’archiver cette adresse.");
    } finally {
      setSaving(false);
    }
  };

  const removeLocation = async (address: ClientAddress) => {
    if (session === null || saving) return;
    setSaving(true);
    setError(null);
    try {
      await removeClientAddressLocation(session, address.id);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Impossible de retirer le point.");
    } finally {
      setSaving(false);
    }
  };

  const edit = (address: ClientAddress) => {
    setDraft({
      label: address.label,
      recipientName: address.recipientName,
      line1: address.line1,
      line2: address.line2,
      city: address.city,
      region: address.region,
      postalCode: address.postalCode,
      neighborhood: address.neighborhood,
      landmark: address.landmark,
      contactPhone: address.contactPhone,
      deliveryInstructions: address.deliveryInstructions,
      pickupPointLabel: address.pickupPointLabel,
      countryCode: address.countryCode,
      isDelivery: address.isDelivery,
    });
    setSelectedPoint(
      address.locationPoint === null
        ? null
        : {
            latitude: Number(address.locationPoint.latitude),
            longitude: Number(address.locationPoint.longitude),
            ...(address.locationPoint.accuracyMeters === null
              ? {}
              : { accuracyMeters: address.locationPoint.accuracyMeters }),
          },
    );
    setEditingAddress(address);
    setAdding(true);
    setError(null);
  };

  if (session === null || connectionState !== "online") {
    return <ContentState message="Connectez-vous pour gérer vos adresses." state="empty" />;
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Adresses et livraison
      </Text>
      <Text style={styles.intro}>
        Enregistrez vos adresses manuellement. La sélection cartographique sera activée uniquement
        lorsqu’une source de carte approuvée sera publiée dans Mansa Control.
      </Text>
      <ActionButton accessibilityHint="Revient au profil" onPress={onBack} variant="secondary">
        Retour
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
      {overviewMode?.mapSelectionEnabled && overviewMode.mapStyleUrl !== null ? (
        <GlassPanel accentColor={theme.accent} style={styles.mapSection}>
          <Text style={styles.cardTitle}>Mes emplacements</Text>
          <Text style={styles.address}>
            Vos repères enregistrés, y compris dans plusieurs pays.
          </Text>
          <ControlledMap
            latitude={0}
            longitude={0}
            markers={(addresses ?? []).flatMap((address) =>
              address.locationPoint === null
                ? []
                : [
                    {
                      id: address.id,
                      latitude: Number(address.locationPoint.latitude),
                      longitude: Number(address.locationPoint.longitude),
                    },
                  ],
            )}
            styleUrl={overviewMode.mapStyleUrl}
            zoom={1}
          />
          {overviewMode.mapAttribution === null ? null : (
            <Text style={styles.attribution}>{overviewMode.mapAttribution}</Text>
          )}
        </GlassPanel>
      ) : null}
      {addresses?.length === 0 && !adding ? (
        <ContentState message="Aucune adresse enregistrée." state="empty" />
      ) : null}
      {addresses?.map((address) => (
        <GlassPanel accentColor={theme.accent} key={address.id} style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{address.label}</Text>
            {address.isDelivery ? <Text style={styles.delivery}>Livraison</Text> : null}
          </View>
          <Text style={styles.address}>{address.recipientName}</Text>
          {address.line1 === null ? null : <Text style={styles.address}>{address.line1}</Text>}
          {address.line2 === null ? null : <Text style={styles.address}>{address.line2}</Text>}
          <Text style={styles.address}>
            {address.city}
            {address.region === null ? "" : `, ${address.region}`}
          </Text>
          {address.neighborhood === null ? null : (
            <Text style={styles.address}>{address.neighborhood}</Text>
          )}
          {address.landmark === null ? null : (
            <Text style={styles.address}>Repère : {address.landmark}</Text>
          )}
          {address.pickupPointLabel === null ? null : (
            <Text style={styles.address}>Retrait : {address.pickupPointLabel}</Text>
          )}
          <Text style={styles.address}>{address.countryCode}</Text>
          {address.locationPoint === null ? null : (
            <Text style={styles.location}>Point de livraison associé</Text>
          )}
          <View style={styles.actions}>
            {address.isDelivery ? null : (
              <ActionButton
                accessibilityHint="Utilise cette adresse pour les livraisons"
                disabled={saving}
                onPress={() => {
                  void makeDelivery(address);
                }}
                variant="secondary"
              >
                Définir pour livraison
              </ActionButton>
            )}
            <ActionButton
              accessibilityHint="Modifie les informations de cette adresse"
              disabled={saving}
              onPress={() => {
                edit(address);
              }}
              variant="secondary"
            >
              Modifier
            </ActionButton>
            {address.locationPoint === null ? null : (
              <ActionButton
                accessibilityHint="Retire le pin cartographique sans supprimer l’adresse"
                disabled={saving}
                onPress={() => {
                  void removeLocation(address);
                }}
                variant="secondary"
              >
                Retirer le point
              </ActionButton>
            )}
            <ActionButton
              accessibilityHint="Archive cette adresse sans supprimer son historique"
              disabled={saving}
              onPress={() => {
                void archive(address);
              }}
              variant="secondary"
            >
              Archiver
            </ActionButton>
          </View>
        </GlassPanel>
      ))}
      {adding ? (
        <GlassPanel accentColor={theme.accent} style={styles.form}>
          <Text style={styles.cardTitle}>
            {editingAddress === null ? "Nouvelle adresse" : "Modifier l’adresse"}
          </Text>
          {addressMode === null ? (
            <Text style={styles.address}>
              La configuration d’adresse de ce pays n’est pas encore publiée.
            </Text>
          ) : (
            <Text style={styles.address}>
              Configuration {addressMode.countryCode} · v{addressMode.version} · saisie manuelle{" "}
              {addressMode.manualEntryEnabled ? "autorisée" : "non autorisée"} · carte{" "}
              {addressMode.mapSelectionEnabled ? "autorisée" : "non autorisée"}
            </Text>
          )}
          {addressMode?.mapSelectionEnabled && addressMode.mapStyleUrl !== null ? (
            <View style={styles.mapSection}>
              <Text style={styles.mapHint}>Touchez la carte pour placer un repère volontaire.</Text>
              <ControlledMap
                latitude={selectedPoint?.latitude ?? 0}
                longitude={selectedPoint?.longitude ?? 0}
                onSelect={setSelectedPoint}
                styleUrl={addressMode.mapStyleUrl}
                zoom={selectedPoint === null ? 1 : 15}
              />
              <Text style={styles.address}>
                {selectedPoint === null
                  ? "Aucun point sélectionné. Vous pouvez enregistrer une adresse manuelle si elle est autorisée."
                  : `Point sélectionné : ${selectedPoint.latitude.toFixed(5)}, ${selectedPoint.longitude.toFixed(5)}`}
              </Text>
              {addressMode.mapAttribution === null ? null : (
                <Text style={styles.attribution}>{addressMode.mapAttribution}</Text>
              )}
            </View>
          ) : null}
          <Field
            label="Libellé"
            onChangeText={(label) => {
              setDraft((value) => ({ ...value, label }));
            }}
            value={draft.label}
          />
          <Field
            label="Destinataire"
            onChangeText={(recipientName) => {
              setDraft((value) => ({ ...value, recipientName }));
            }}
            value={draft.recipientName}
          />
          <Field
            label="Rue ou adresse (facultatif)"
            onChangeText={(line1) => {
              setDraft((value) => ({ ...value, line1: line1 || null }));
            }}
            value={draft.line1 ?? ""}
          />
          <Field
            label="Complément (facultatif)"
            onChangeText={(line2) => {
              setDraft((value) => ({ ...value, line2: line2 || null }));
            }}
            value={draft.line2 ?? ""}
          />
          <Field
            label="Ville"
            onChangeText={(city) => {
              setDraft((value) => ({ ...value, city }));
            }}
            value={draft.city}
          />
          <Field
            label="Région (facultatif)"
            onChangeText={(region) => {
              setDraft((value) => ({ ...value, region: region || null }));
            }}
            value={draft.region ?? ""}
          />
          <Field
            label="Code postal (facultatif)"
            onChangeText={(postalCode) => {
              setDraft((value) => ({ ...value, postalCode: postalCode || null }));
            }}
            value={draft.postalCode ?? ""}
          />
          <Field
            label="Quartier (facultatif)"
            onChangeText={(neighborhood) => {
              setDraft((value) => ({ ...value, neighborhood: neighborhood || null }));
            }}
            value={draft.neighborhood ?? ""}
          />
          <Field
            label="Repère (facultatif)"
            onChangeText={(landmark) => {
              setDraft((value) => ({ ...value, landmark: landmark || null }));
            }}
            value={draft.landmark ?? ""}
          />
          <Field
            keyboardType="phone-pad"
            label="Téléphone de livraison (facultatif)"
            onChangeText={(contactPhone) => {
              setDraft((value) => ({ ...value, contactPhone: contactPhone || null }));
            }}
            value={draft.contactPhone ?? ""}
          />
          <Field
            label="Instructions de livraison (facultatif)"
            multiline
            onChangeText={(deliveryInstructions) => {
              setDraft((value) => ({
                ...value,
                deliveryInstructions: deliveryInstructions || null,
              }));
            }}
            value={draft.deliveryInstructions ?? ""}
          />
          <Field
            label="Point de retrait (facultatif)"
            onChangeText={(pickupPointLabel) => {
              setDraft((value) => ({ ...value, pickupPointLabel: pickupPointLabel || null }));
            }}
            value={draft.pickupPointLabel ?? ""}
          />
          <Field
            autoCapitalize="characters"
            label="Pays (code ISO)"
            maxLength={2}
            onChangeText={(countryCode) => {
              setDraft((value) => ({ ...value, countryCode }));
            }}
            value={draft.countryCode}
          />
          <MotionPressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: draft.isDelivery }}
            onPress={() => {
              setDraft((value) => ({ ...value, isDelivery: !value.isDelivery }));
            }}
            style={styles.deliveryToggle}
          >
            <View style={[styles.check, draft.isDelivery ? styles.checkActive : null]} />
            <Text style={styles.address}>Utiliser pour les livraisons</Text>
          </MotionPressable>
          <ActionButton
            accessibilityHint="Enregistre cette adresse dans votre profil"
            disabled={saving || addressMode?.manualEntryEnabled === false}
            onPress={() => void save()}
          >
            {saving
              ? "Enregistrement…"
              : editingAddress === null
                ? "Enregistrer l’adresse"
                : "Enregistrer les modifications"}
          </ActionButton>
          <ActionButton
            accessibilityHint="Ferme le formulaire sans enregistrer"
            disabled={saving}
            onPress={() => {
              setAdding(false);
              setEditingAddress(null);
              setDraft(emptyAddress);
              setSelectedPoint(null);
            }}
            variant="secondary"
          >
            Annuler
          </ActionButton>
        </GlassPanel>
      ) : (
        <ActionButton
          accessibilityHint="Ouvre le formulaire d’une nouvelle adresse"
          onPress={() => {
            setAdding(true);
          }}
        >
          Ajouter une adresse
        </ActionButton>
      )}
    </ScrollView>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={colors.textMuted}
      style={styles.input}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  intro: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  card: { gap: spacing.xs },
  form: { gap: spacing.sm },
  cardHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  cardTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  delivery: { color: theme.accent, fontSize: typography.caption, fontWeight: "800" },
  location: { color: theme.accent, fontSize: typography.caption, fontWeight: "700" },
  address: { color: colors.textMuted, fontSize: typography.body, lineHeight: 21 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  deliveryToggle: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  check: { borderColor: colors.border, borderRadius: 5, borderWidth: 1, height: 18, width: 18 },
  checkActive: { backgroundColor: theme.accent, borderColor: theme.accent },
  mapSection: { gap: spacing.sm },
  mapHint: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  attribution: { color: colors.textMuted, fontSize: typography.caption },
});
