import { useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import {
  HOME_WIDGETS,
  defaultHomeWidgets,
  moveHomeWidget,
  type HomeWidget,
} from "../theme/home-widgets";
import { colors, radius, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { ClientModal } from "./ClientModal";
import { MotionPressable } from "@mansa/mobile-ui";

export function HomeWidgetEditor({
  initial,
  onApply,
  onClose,
}: {
  initial: HomeWidget[];
  onApply: (widgets: HomeWidget[]) => Promise<void>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const applying = useRef(false);

  const updateWidget = (id: HomeWidget["id"], update: (widget: HomeWidget) => HomeWidget) => {
    setDraft((current) => current.map((widget) => (widget.id === id ? update(widget) : widget)));
  };

  const apply = async () => {
    if (applying.current) return;
    applying.current = true;
    setBusy(true);
    setError(false);
    try {
      await onApply(draft);
    } catch {
      setError(true);
      setBusy(false);
      applying.current = false;
    }
  };

  return (
    <ClientModal
      visible
      presentationStyle="fullScreen"
      onRequestClose={() => {
        if (!applying.current) onClose();
      }}
    >
      <ScrollView style={styles.page} contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          Widgets de l’accueil
        </Text>
        <Text style={styles.copy}>
          Choisissez les raccourcis, leur ordre et leur largeur. Le solde, les actions rapides et
          l’activité restent toujours accessibles.
        </Text>
        {draft.map((widget, index) => {
          const definition = HOME_WIDGETS.find(({ id }) => id === widget.id);
          if (definition === undefined) return null;
          return (
            <View key={widget.id} style={styles.row}>
              <Text accessibilityRole="header" style={styles.label}>
                {definition.label}
              </Text>
              <Text style={styles.copy}>
                {widget.visible
                  ? `${widget.size === "wide" ? "Large" : "Compact"} · position ${String(index + 1)}`
                  : "Masqué"}
              </Text>
              <View style={styles.controls}>
                <Control
                  label={widget.visible ? "Masquer" : "Afficher"}
                  name={definition.label}
                  disabled={busy}
                  onPress={() => {
                    updateWidget(widget.id, (item) => ({ ...item, visible: !item.visible }));
                  }}
                />
                <Control
                  label={widget.size === "wide" ? "Compacter" : "Élargir"}
                  name={definition.label}
                  disabled={busy || !widget.visible}
                  onPress={() => {
                    updateWidget(widget.id, (item) => ({
                      ...item,
                      size: item.size === "wide" ? "compact" : "wide",
                    }));
                  }}
                />
                <Control
                  label="Monter"
                  name={definition.label}
                  disabled={busy || index === 0}
                  onPress={() => {
                    setDraft((current) => moveHomeWidget(current, widget.id, -1));
                  }}
                />
                <Control
                  label="Descendre"
                  name={definition.label}
                  disabled={busy || index === draft.length - 1}
                  onPress={() => {
                    setDraft((current) => moveHomeWidget(current, widget.id, 1));
                  }}
                />
              </View>
            </View>
          );
        })}
        <ActionButton
          accessibilityHint="Prépare la disposition initiale, sans l’enregistrer"
          variant="secondary"
          disabled={busy}
          onPress={() => {
            setDraft(defaultHomeWidgets());
          }}
        >
          Rétablir la disposition initiale
        </ActionButton>
        {error ? (
          <Text accessibilityRole="alert" style={styles.error}>
            Impossible d’enregistrer. Votre disposition précédente a été conservée.
          </Text>
        ) : null}
        <ActionButton
          accessibilityHint="Enregistre la disposition pour ce compte sur cet appareil"
          disabled={busy}
          onPress={() => {
            void apply();
          }}
        >
          Appliquer
        </ActionButton>
        <ActionButton
          accessibilityHint="Quitte sans enregistrer la disposition"
          disabled={busy}
          variant="secondary"
          onPress={onClose}
        >
          Annuler
        </ActionButton>
      </ScrollView>
    </ClientModal>
  );
}

function Control({
  label,
  name,
  disabled,
  onPress,
}: {
  label: string;
  name: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <MotionPressable
      accessibilityLabel={`${label} : ${name}`}
      disabled={disabled}
      onPress={onPress}
      style={styles.control}
    >
      <Text style={styles.label}>{label}</Text>
    </MotionPressable>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.background, flex: 1 },
  content: { gap: spacing.md, padding: spacing.lg, paddingTop: spacing.xxl },
  title: { color: colors.text, fontSize: 25, fontWeight: "700" },
  copy: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  label: { color: colors.text, fontSize: 14, fontWeight: "700" },
  row: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.md,
  },
  controls: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  control: {
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.pill,
    justifyContent: "center",
    minHeight: 44,
    paddingHorizontal: spacing.sm,
  },
  error: { color: colors.danger, fontSize: 14 },
});
