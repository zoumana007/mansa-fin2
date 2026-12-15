import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop } from "react-native-svg";
import { MansaIcon } from "../components/MansaIcon";
import { colors, clientSpaceThemes } from "../theme/tokens";

const groups = [
  "Indices",
  "Actions",
  "ETF",
  "Crypto",
  "Obligations",
  "Matières",
  "Devises",
] as const;
const periods = ["1 J", "1 S", "1 M", "3 M", "1 A", "Tout"] as const;
const catalog = [
  ["Indices", "Horizon Monde", "MONDE · indice fictif", 105, 47],
  ["Indices", "Horizon Afrique", "AFRIQUE · indice fictif", 98, 85],
  ["Actions", "Kora Énergies", "KORA · entreprise fictive", 114, 55],
  ["Actions", "Atlas Numérique", "ATLAS · entreprise fictive", 102, 14],
  ["ETF", "Panier Monde", "MONDE · fonds fictif", 110, 31],
  ["ETF", "Panier Régions", "RÉGIONS · fonds fictif", 95, 82],
  ["Crypto", "Réseau Azur", "AZUR · jeton fictif", 123, 14],
  ["Crypto", "Réseau Nova", "NOVA · jeton fictif", 86, 65],
  ["Obligations", "Horizon Court Terme", "HCT · titre fictif", 104, 51],
  ["Obligations", "Horizon Long Terme", "HLT · titre fictif", 97, 60],
  ["Matières", "Panier Métaux", "MÉTAUX · indice fictif", 108, 27],
  ["Matières", "Panier Énergie", "ÉNERGIE · indice fictif", 91, 62],
  ["Devises", "Change Europe", "EUR · scénario fictif", 102, 76],
  ["Devises", "Change Amériques", "USD · scénario fictif", 98, 11],
] as const;
type Asset = (typeof catalog)[number];
const accent = clientSpaceThemes.finance.accent;

function demoSeries(asset: Asset, period: number) {
  const end = asset[3];
  const windowSize = [13, 35, 91, 157, 241, 361][period] ?? 91;
  return Array.from({ length: windowSize }, (_, offset) => {
    const i = 361 - windowSize + offset;
    if (i === 360) return end;
    return (
      100 +
      (end - 100) * (i / 360) +
      (Math.sin(i * 0.09 + asset[4]) * 6 + Math.sin(i * 0.53 + asset[4]) * 1.5) *
        Math.sin((Math.PI * i) / 360)
    );
  });
}

function DemoCurve({
  asset,
  period,
  miniature = false,
}: {
  asset: Asset;
  period: number;
  miniature?: boolean;
}) {
  const series = demoSeries(asset, period);
  const max = Math.max(...series);
  const min = Math.min(...series);
  const points = series.map((value, i) => ({
    x: 4 + (312 * i) / (series.length - 1),
    y: 8 + ((max - value) * 65) / Math.max(1, max - min),
  }));
  const path = points
    .map(({ x, y }, i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");
  const tint = asset[3] >= (series[0] ?? 100) ? accent : "#F2A083";
  const end = points.at(-1);
  return (
    <Svg
      width="100%"
      height={miniature ? 35 : 120}
      viewBox="0 0 320 88"
      preserveAspectRatio="none"
      accessible={false}
    >
      {miniature ? null : (
        <>
          <Defs>
            <LinearGradient id="demoMarketFill" x1="0%" y1="0%" x2="0%" y2="100%">
              <Stop offset="0" stopColor={tint} stopOpacity={0.28} />
              <Stop offset="1" stopColor={tint} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {[14, 38, 63].map((y) => (
            <Line
              key={y}
              x1={4}
              x2={316}
              y1={y}
              y2={y}
              stroke={colors.border}
              strokeDasharray="3 5"
            />
          ))}
          <Path d={`${path} L316,86 L4,86 Z`} fill="url(#demoMarketFill)" />
          {end ? <Circle cx={end.x} cy={end.y} r={3.5} fill={tint} /> : null}
        </>
      )}
      <Path
        d={path}
        fill="none"
        stroke={tint}
        strokeWidth={miniature ? 4 : 2.5}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MarketDemo() {
  const [group, setGroup] = useState<(typeof groups)[number]>("Indices");
  const [period, setPeriod] = useState(2);
  const [asset, setAsset] = useState<Asset>(catalog[0]);
  const [saved, setSaved] = useState<readonly string[]>([]);
  const [watchlist, setWatchlist] = useState(false);
  const isSaved = saved.includes(asset[1]);
  const visible = watchlist
    ? catalog.filter((item) => saved.includes(item[1]))
    : catalog.filter((item) => item[0] === group);
  return (
    <View style={styles.section}>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>MODE DÉMONSTRATION</Text>
        <View style={styles.row}>
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.heading}>
              {asset[1]}
            </Text>
            <Text style={styles.muted}>{asset[2]}</Text>
          </View>
          <MotionPressable
            accessibilityLabel={
              isSaved ? "Retirer de la liste de suivi" : "Ajouter à la liste de suivi"
            }
            accessibilityState={{ selected: isSaved }}
            onPress={() => {
              setSaved((items) =>
                items.includes(asset[1])
                  ? items.filter((item) => item !== asset[1])
                  : [...items, asset[1]],
              );
            }}
            style={styles.icon}
          >
            <MansaIcon name="heart" color={isSaved ? accent : colors.textMuted} />
          </MotionPressable>
        </View>
        <View style={styles.row}>
          <Text style={styles.value}>{asset[3]} pts</Text>
          <Text style={styles.muted}>Base fictive : 100</Text>
        </View>
        <DemoCurve asset={asset} period={period} />
        <View style={styles.periods}>
          {periods.map((label, index) => (
            <MotionPressable
              key={label}
              accessibilityLabel={`Période ${label}`}
              accessibilityState={{ selected: index === period }}
              onPress={() => {
                setPeriod(index);
              }}
              containerStyle={styles.periodCell}
              style={[styles.chip, period === index && styles.active]}
            >
              <Text style={styles.chipText}>{label}</Text>
            </MotionPressable>
          ))}
        </View>
        <Text style={styles.muted}>
          Courbe synthétique · ni cotation réelle, ni conseil, ni ordre.
        </Text>
      </View>
      <View style={styles.row}>
        <Text accessibilityRole="header" style={[styles.heading, styles.copy]}>
          {watchlist ? "Ma liste de suivi" : "Explorer les actifs"}
        </Text>
        <MotionPressable
          accessibilityState={{ selected: watchlist }}
          onPress={() => {
            setWatchlist((value) => !value);
          }}
          style={[styles.chip, watchlist && styles.active]}
        >
          <Text style={styles.chipText}>Liste de suivi</Text>
        </MotionPressable>
      </View>
      {watchlist ? null : (
        <View style={styles.group}>
          {groups.map((label) => (
            <MotionPressable
              key={label}
              accessibilityRole="tab"
              accessibilityState={{ selected: label === group }}
              onPress={() => {
                setGroup(label);
                const first = catalog.find((item) => item[0] === label);
                if (first) setAsset(first);
              }}
              style={[styles.chip, label === group && styles.active]}
            >
              <Text style={styles.chipText}>{label}</Text>
            </MotionPressable>
          ))}
        </View>
      )}
      {visible.length ? (
        visible.map((item) => (
          <MotionPressable
            key={item[1]}
            accessibilityLabel={item[1]}
            accessibilityState={{ selected: asset === item }}
            onPress={() => {
              setAsset(item);
            }}
            style={styles.assetRow}
          >
            <View style={styles.copy}>
              <Text style={styles.label}>{item[1]}</Text>
              <Text style={styles.muted}>{item[2]}</Text>
            </View>
            <View style={styles.spark}>
              <DemoCurve asset={item} period={period} miniature />
            </View>
            <MansaIcon name="chevronRight" color={accent} size={16} />
          </MotionPressable>
        ))
      ) : (
        <Text style={styles.muted}>Ajoute un exemple avec le cœur pour le retrouver ici.</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  card: {
    padding: 14,
    gap: 8,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 22,
    borderColor: colors.border,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  copy: { flex: 1, gap: 3 },
  eyebrow: { color: accent, fontSize: 10, fontWeight: "800", letterSpacing: 1.4 },
  heading: { color: colors.text, fontSize: 18, fontWeight: "800" },
  muted: { color: colors.textMuted, fontSize: 12 },
  value: { color: colors.text, fontSize: 30, fontWeight: "800", letterSpacing: -1 },
  label: { color: colors.text, fontSize: 14, fontWeight: "700" },
  periods: { flexDirection: "row", gap: 4 },
  periodCell: { flex: 1, minWidth: 0 },
  group: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 7,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderRadius: 14,
  },
  active: { backgroundColor: "rgba(116,222,197,0.16)" },
  chipText: { color: colors.text, fontSize: 11, fontWeight: "700" },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderRadius: 22,
  },
  assetRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 11,
    gap: 8,
    minHeight: 58,
    borderRadius: 15,
    backgroundColor: colors.surface,
  },
  spark: { width: 65 },
});
