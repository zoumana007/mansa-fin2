import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import type { ClientSession } from "../api/client-session";
import {
  claimDeferredHomePhoto,
  deferHomePhoto,
  pickHomePhoto,
  saveHomeAppearance,
} from "../services/home-appearance-device";
import {
  homeAppearancePresets,
  homeAppearancePresetIds,
  homePhotoTreatments,
  type HomeAppearance,
} from "../theme/home-appearance";
import { clientSpaceThemes, colors, radius, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { ClientModal } from "./ClientModal";
import { HomeAppearanceBackdrop } from "./HomeAppearanceBackdrop";

const treatments = {
  natural: "Naturel",
  cinematic: "Cinématique",
  monochrome: "Noir et blanc",
} as const;
const framingActions = [
  { field: "zoom", step: -0.25, label: "Zoom −" },
  { field: "zoom", step: 0.25, label: "Zoom +" },
  { field: "x", step: -0.25, label: "À gauche" },
  { field: "x", step: 0.25, label: "À droite" },
  { field: "y", step: -0.25, label: "En haut" },
  { field: "y", step: 0.25, label: "En bas" },
] as const;

export function HomeAppearanceEditor({
  initial,
  session,
  onClose,
  onApply,
}: {
  initial: HomeAppearance;
  session: ClientSession;
  onClose: () => void;
  onApply: (appearance: HomeAppearance) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const active = useRef(false);
  const disposable = useRef<Awaited<ReturnType<typeof pickHomePhoto>>>(null);
  const { apiBaseUrl, payerWalletId } = session;
  useEffect(() => {
    active.current = true;
    const resumed = claimDeferredHomePhoto({ apiBaseUrl, payerWalletId });
    if (resumed !== null) {
      disposable.current = resumed;
      setDraft(resumed.appearance);
    }
    return () => {
      active.current = false;
      disposable.current?.dispose();
    };
  }, [apiBaseUrl, payerWalletId]);

  const run = async (action: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      if (active.current)
        setError(
          "La modification n’a pas été enregistrée. Utilisez un JPEG ou PNG valide (8 Mo et 24 Mpx maximum), ou réessayez.",
        );
    } finally {
      locked.current = false;
      if (active.current) setBusy(false);
    }
  };

  return (
    <ClientModal
      visible
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (!locked.current) onClose();
      }}
    >
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Personnaliser l’accueil
        </Text>
        <Text style={styles.copy}>
          Choisissez une ambiance ou votre propre photo. Le réglage reste sur cet appareil, pour ce
          compte.
        </Text>
        <View style={styles.preview} accessible accessibilityLabel="Aperçu du fond, solde masqué">
          <HomeAppearanceBackdrop appearance={draft} />
          <Text style={styles.copy}>SOLDE DISPONIBLE</Text>
          <Text style={styles.balance}>••••••</Text>
        </View>
        <View accessibilityRole="radiogroup" style={styles.choices}>
          {homeAppearancePresetIds.map((kind) => (
            <Choice
              key={kind}
              label={homeAppearancePresets[kind].label}
              swatch={homeAppearancePresets[kind].swatch}
              selected={draft.kind === kind}
              disabled={busy}
              onPress={() => {
                setDraft({ kind });
              }}
            />
          ))}
          <Choice
            label="Ma propre photo"
            selected={draft.kind === "photo"}
            disabled={busy}
            onPress={() => {
              void run(async () => {
                const picked = await pickHomePhoto();
                if (picked === null) return;
                if (!active.current) {
                  deferHomePhoto({ apiBaseUrl, payerWalletId }, picked);
                  return;
                }
                disposable.current?.dispose();
                disposable.current = picked;
                setDraft(picked.appearance);
              });
            }}
          />
        </View>
        {draft.kind !== "photo" ? null : (
          <>
            <Text accessibilityRole="header" style={styles.label}>
              Recadrer la photo
            </Text>
            <View style={styles.choices}>
              {framingActions.map(({ field, step, label }) => {
                const next =
                  field === "zoom"
                    ? Math.max(1, Math.min(2.5, draft.zoom + step))
                    : Math.max(-1, Math.min(1, draft[field] + step));
                return (
                  <MotionPressable
                    key={label}
                    accessibilityLabel={label}
                    disabled={
                      busy || next === draft[field] || (field !== "zoom" && draft.zoom === 1)
                    }
                    style={styles.choice}
                    onPress={() => {
                      setDraft({ ...draft, [field]: next });
                    }}
                  >
                    <Text style={styles.label}>{label}</Text>
                  </MotionPressable>
                );
              })}
            </View>
            <Text accessibilityRole="header" style={styles.label}>
              Traitement
            </Text>
            <View accessibilityRole="radiogroup" style={styles.choices}>
              {homePhotoTreatments.map((treatment) => (
                <Choice
                  key={treatment}
                  label={treatments[treatment]}
                  selected={draft.treatment === treatment}
                  disabled={busy}
                  onPress={() => {
                    setDraft({ ...draft, treatment });
                  }}
                />
              ))}
            </View>
          </>
        )}
        {error === null ? null : (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}
        <ActionButton
          accessibilityHint="Enregistre le fond affiché dans cet aperçu"
          disabled={busy}
          onPress={() => {
            void run(async () => {
              const saved = await saveHomeAppearance(session, draft);
              if (active.current) onApply(saved);
            });
          }}
        >
          Appliquer à l’accueil
        </ActionButton>
        <ActionButton
          accessibilityHint="Ferme sans modifier l’accueil"
          disabled={busy}
          onPress={onClose}
          variant="secondary"
        >
          Annuler
        </ActionButton>
      </ScrollView>
    </ClientModal>
  );
}

function Choice({
  label,
  swatch,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  swatch?: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, selected ? styles.selected : null]}
    >
      {swatch ? (
        <View accessible={false} style={[styles.swatch, { backgroundColor: swatch }]} />
      ) : null}
      <Text style={styles.label}>
        {label}
        {selected ? " ✓" : ""}
      </Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.background, flex: 1 },
  content: { gap: spacing.md, padding: spacing.lg, paddingTop: spacing.xxl },
  title: { color: colors.text, fontSize: 25, fontWeight: "700" },
  copy: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  preview: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 220,
    overflow: "hidden",
    padding: spacing.lg,
  },
  balance: { color: colors.text, fontSize: 32, fontWeight: "700" },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choice: {
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: spacing.md,
  },
  swatch: { width: 18, height: 18, borderRadius: 9, borderWidth: 1, borderColor: colors.border },
  selected: {
    backgroundColor: clientSpaceThemes.home.glow,
    borderColor: clientSpaceThemes.home.accent,
  },
  label: { color: colors.text, fontSize: 14, fontWeight: "700" },
  error: { color: colors.danger, fontSize: 14 },
});
