import { StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "../theme/tokens";

/**
 * Écran de lancement affiché pendant la restauration réelle d’une session.
 * Il ne porte ni chiffre, ni promesse de disponibilité : l’état suivant est
 * déterminé uniquement après la lecture sécurisée de la session locale.
 */
export function SplashScreen() {
  return (
    <View accessibilityLabel="Préparation sécurisée de Mansa" style={styles.container}>
      <View accessibilityElementsHidden style={styles.composition}>
        <View style={[styles.glow, styles.glowJade]} />
        <View style={[styles.glow, styles.glowGold]} />
        <View style={styles.mark}>
          <Text style={styles.initial}>M</Text>
        </View>
      </View>
      <View style={styles.copy}>
        <Text accessibilityRole="header" style={styles.brand}>
          MANSA
        </Text>
        <Text style={styles.tagline}>Votre espace financier personnel.</Text>
      </View>
      <View accessibilityLiveRegion="polite" style={styles.status}>
        <View style={styles.statusDot} />
        <Text style={styles.statusText}>Préparation de votre espace sécurisé</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    backgroundColor: colors.background,
    flex: 1,
    justifyContent: "center",
    padding: spacing.xl,
  },
  composition: { alignItems: "center", height: 210, justifyContent: "center", width: 210 },
  glow: { borderRadius: radius.pill, position: "absolute" },
  glowJade: {
    backgroundColor: "rgba(123, 216, 195, 0.13)",
    height: 184,
    transform: [{ translateX: -24 }, { translateY: -17 }],
    width: 184,
  },
  glowGold: {
    backgroundColor: "rgba(210, 174, 115, 0.17)",
    height: 142,
    transform: [{ translateX: 34 }, { translateY: 30 }],
    width: 142,
  },
  mark: {
    alignItems: "center",
    backgroundColor: "rgba(18, 29, 27, 0.80)",
    borderColor: "rgba(244, 248, 245, 0.20)",
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 110,
    justifyContent: "center",
    shadowColor: "#000000",
    shadowOpacity: 0.32,
    shadowRadius: 28,
    width: 110,
  },
  initial: {
    color: colors.primary,
    fontSize: 51,
    fontWeight: "800",
    letterSpacing: -4,
    marginLeft: -3,
  },
  copy: { alignItems: "center", gap: spacing.sm, marginTop: spacing.xl },
  brand: { color: colors.text, fontSize: 21, fontWeight: "900", letterSpacing: 5.5 },
  tagline: { color: colors.textMuted, fontSize: 15, textAlign: "center" },
  status: {
    alignItems: "center",
    bottom: spacing.xl,
    flexDirection: "row",
    gap: spacing.sm,
    position: "absolute",
  },
  statusDot: { backgroundColor: colors.accent, borderRadius: radius.pill, height: 7, width: 7 },
  statusText: { color: colors.textMuted, fontSize: 12, fontWeight: "700" },
});
