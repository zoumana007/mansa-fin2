import { ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import { SafeAreaView } from "react-native-safe-area-context";
import { clientMotionLevels } from "../theme/client-motion";
import { colors, radius, spacing } from "../theme/tokens";
import { ActionButton } from "./ActionButton";
import { ClientModal } from "./ClientModal";
import { useClientMotionSettings } from "./ClientMotionPreferences";

const labels = { reduced: "Réduite", subtle: "Discrète", full: "Complète" };
const descriptions = {
  reduced: "Pas de transition décorative.",
  subtle: "Fondus courts et mouvements légers.",
  full: "Transitions plus visibles, sans effets lourds.",
};

export function ClientMotionSettings({ onClose }: { onClose: () => void }) {
  const settings = useClientMotionSettings();
  if (settings === null) return null;
  const { ready, saving, failed, preferences, systemReduced, save } = settings;
  return (
    <ClientModal visible presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={styles.page}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text accessibilityRole="header" style={styles.title}>
            Animations, vibrations et sons
          </Text>
          <Text style={styles.copy}>
            Ces préférences s’appliquent à Mansa Client sur cet appareil.
          </Text>
          {systemReduced ? (
            <Text accessibilityLiveRegion="polite" style={styles.copy}>
              Votre téléphone demande de réduire les animations. Ce réglage système reste
              prioritaire.
            </Text>
          ) : null}
          <View accessibilityRole="radiogroup" style={styles.options}>
            {clientMotionLevels.map((level) => (
              <MotionPressable
                key={level}
                accessibilityRole="radio"
                accessibilityLabel={labels[level]}
                accessibilityHint={descriptions[level]}
                accessibilityState={{ selected: preferences.level === level }}
                disabled={!ready || saving}
                onPress={() => {
                  if (preferences.level !== level) void save({ ...preferences, level });
                }}
                style={[styles.option, preferences.level === level ? styles.selected : null]}
              >
                <Text style={styles.label}>
                  {labels[level]}
                  {preferences.level === level ? " ✓" : ""}
                </Text>
                <Text style={styles.copy}>{descriptions[level]}</Text>
              </MotionPressable>
            ))}
          </View>
          <View style={styles.feedback}>
            <View style={styles.copyBlock}>
              <Text style={styles.label}>Vibrations</Text>
              <Text style={styles.copy}>
                Retour tactile pendant la présentation et le parcours de l’activité.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Activer les vibrations Mansa"
              value={preferences.vibration}
              disabled={!ready || saving}
              onValueChange={(vibration) => {
                void save({ ...preferences, vibration });
              }}
            />
          </View>
          <View style={styles.feedback}>
            <View style={styles.copyBlock}>
              <Text style={styles.label}>Son de l’activité</Text>
              <Text style={styles.copy}>Tic discret quand le solde historique change.</Text>
            </View>
            <Switch
              accessibilityLabel="Activer le tic sonore de l’activité"
              value={preferences.activitySound}
              disabled={!ready || saving}
              onValueChange={(activitySound) => {
                void save({ ...preferences, activitySound });
              }}
            />
          </View>
          {failed ? (
            <Text accessibilityRole="alert" style={styles.error}>
              La préférence n’a pas pu être lue ou enregistrée. Réessayez sur cet appareil.
            </Text>
          ) : null}
          <ActionButton variant="secondary" accessibilityHint="Revient au profil" onPress={onClose}>
            Fermer
          </ActionButton>
        </ScrollView>
      </SafeAreaView>
    </ClientModal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { gap: spacing.md, padding: spacing.lg },
  options: { gap: spacing.sm },
  title: { color: colors.text, fontSize: 25, fontWeight: "700" },
  label: { color: colors.text, fontSize: 16, fontWeight: "700" },
  copy: { color: colors.textMuted, fontSize: 14, lineHeight: 20 },
  option: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.xs,
    minHeight: 52,
    padding: spacing.md,
  },
  selected: { borderColor: colors.accent },
  feedback: { alignItems: "center", flexDirection: "row", gap: spacing.md },
  copyBlock: { flex: 1, gap: spacing.xs },
  error: { color: colors.danger, fontSize: 14 },
});
