import { useDeferredValue, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import Svg, { Path } from "react-native-svg";
import { worldCountries } from "../maps/world-countries";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const theme = clientSpaceThemes.finance;
const names =
  typeof Intl.DisplayNames === "function"
    ? new Intl.DisplayNames(["fr"], { type: "region", fallback: "none" })
    : null;
const options = Array.from(
  new Map(
    worldCountries.flatMap(({ code, name }) =>
      code !== null && /^[A-Z]{2}$/u.test(code)
        ? [[code, { code, name: names?.of(code) ?? name }] as const]
        : [],
    ),
  ).values(),
).sort((a, b) => a.name.localeCompare(b.name, "fr"));
const normalize = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function FinanceWorldMap() {
  const [selected, setSelected] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const term = normalize(useDeferredValue(query));
  const matches =
    term === ""
      ? []
      : options
          .filter(({ code, name }) => normalize(name).includes(term) || code.toLowerCase() === term)
          .slice(0, 8);
  const country = options.find(({ code }) => code === selected);
  return (
    <GlassPanel accentColor={theme.accent} style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>
        Carte du monde
      </Text>
      <Text style={styles.body}>Choisissez un pays sur la carte ou par son nom.</Text>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height={180} viewBox="0 0 720 360">
          {worldCountries.map(({ code, name, path }) => (
            <Path
              key={name}
              d={path}
              fillRule="evenodd"
              stroke={colors.border}
              strokeWidth={0.8}
              fill={code !== null && code === selected ? theme.accent : colors.surfaceGlass}
              {...(code !== null && /^[A-Z]{2}$/u.test(code)
                ? {
                    onPress: () => {
                      setSelected(code);
                    },
                  }
                : {})}
            />
          ))}
        </Svg>
      </View>
      <TextInput
        value={query}
        onChangeText={setQuery}
        accessibilityLabel="Rechercher un pays"
        placeholder="Nom ou code du pays"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
      />
      {term !== "" && matches.length === 0 ? (
        <Text style={styles.body}>Aucun pays correspondant.</Text>
      ) : null}
      {matches.map(({ code, name }) => (
        <MotionPressable
          key={code}
          accessibilityRole="button"
          accessibilityState={{ selected: code === selected }}
          onPress={() => {
            setSelected(code);
            setQuery("");
          }}
          style={styles.input}
        >
          <Text style={styles.body}>
            {name} · {code}
          </Text>
        </MotionPressable>
      ))}
      {country === undefined ? null : (
        <View accessibilityLiveRegion="polite" style={styles.panel}>
          <Text accessibilityRole="header" style={styles.heading}>
            {country.name} · {country.code}
          </Text>
          <Text style={styles.body}>
            Aucune cotation vérifiée publiée ici. Pas de source de marché ni de date de cotation à
            afficher.
          </Text>
        </View>
      )}
      <Text style={styles.body}>
        Fond géographique : Natural Earth 1:110m, v5.1.2. Ce fond ne fournit aucune donnée de
        marché.
      </Text>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  panel: { padding: spacing.md, gap: spacing.sm },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body },
  input: {
    padding: spacing.sm,
    color: colors.text,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
  },
});
