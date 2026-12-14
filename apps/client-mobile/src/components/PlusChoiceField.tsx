import { useState } from "react";
import { FlatList, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { MotionPressable } from "@mansa/mobile-ui";
import { ClientModal } from "./ClientModal";
import { MansaIcon } from "./MansaIcon";
import { normalizePlusQuery, plusFieldChoices } from "../utils/mansa-plus-preview";
import { colors, radius } from "../theme/tokens";

export function PlusChoiceField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const options = plusFieldChoices(label);
  const term = normalizePlusQuery(query);
  const results = options.filter((option) =>
    normalizePlusQuery(`${option.name} ${option.code}`).includes(term),
  );
  const choose = (name: string) => {
    onChange(name);
    setOpen(false);
  };
  return (
    <>
      <MotionPressable
        accessibilityRole="button"
        accessibilityLabel={value ? `${label} : ${value}` : label}
        onPress={() => {
          setQuery("");
          setOpen(true);
        }}
        style={styles.field}
      >
        <View style={styles.copy}>
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value}>{value || "Sélectionner"}</Text>
        </View>
        <MansaIcon name="chevronDown" color={colors.accent} size={19} />
      </MotionPressable>
      {open ? (
        <ClientModal
          visible
          presentationStyle="fullScreen"
          animationType="slide"
          onRequestClose={() => setOpen(false)}
        >
          <SafeAreaView style={styles.page}>
            <View style={styles.heading}>
              <Text accessibilityRole="header" style={styles.title}>
                {label}
              </Text>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel="Fermer la sélection"
                onPress={() => setOpen(false)}
                style={styles.close}
              >
                <MansaIcon name="close" color={colors.text} />
              </MotionPressable>
            </View>
            <View style={styles.field}>
              <MansaIcon name="search" color={colors.textMuted} size={19} />
              <TextInput
                accessibilityLabel={`Rechercher : ${label}`}
                placeholder="Rechercher"
                placeholderTextColor={colors.textMuted}
                value={query}
                onChangeText={setQuery}
                maxLength={70}
                style={styles.search}
              />
            </View>
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={results}
              keyExtractor={(item) => item.code}
              renderItem={({ item }) => (
                <MotionPressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.name === value }}
                  onPress={() => choose(item.name)}
                  style={styles.row}
                >
                  <Text style={styles.value}>{item.name}</Text>
                  <Text style={styles.label}>
                    {item.name === value ? "✓" : item.code.length === 2 ? item.code : "›"}
                  </Text>
                </MotionPressable>
              )}
              ListEmptyComponent={
                /^ville/i.test(label) && query.trim() ? (
                  <MotionPressable
                    accessibilityRole="button"
                    style={styles.row}
                    onPress={() => choose(query.trim())}
                  >
                    <Text style={styles.value}>Choisir « {query.trim()} »</Text>
                  </MotionPressable>
                ) : (
                  <Text style={styles.empty}>Aucun résultat.</Text>
                )
              }
            />
          </SafeAreaView>
        </ClientModal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 16, gap: 12 },
  heading: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { flex: 1, color: colors.text, fontSize: 24, fontWeight: "800" },
  close: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  field: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  copy: { flex: 1, gap: 2 },
  label: { color: colors.textMuted, fontSize: 12 },
  value: { flexShrink: 1, color: colors.text, fontSize: 15 },
  search: { flex: 1, color: colors.text, minHeight: 40 },
  row: {
    minHeight: 50,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 10,
    alignItems: "center",
    justifyContent: "space-between",
    flexDirection: "row",
    gap: 10,
  },
  empty: { color: colors.textMuted, padding: 14 },
});
