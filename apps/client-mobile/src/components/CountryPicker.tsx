import { useDeferredValue, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { ClientModal as Modal } from "./ClientModal";
import { SafeAreaView } from "react-native-safe-area-context";
import { countryFlag, countryOptions, type CountryOption } from "../config/countries";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { MansaIcon } from "./MansaIcon";

export function CountryPicker({
  selected,
  onSelect,
}: {
  selected: CountryOption;
  onSelect: (country: CountryOption) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query.trim().toLocaleLowerCase("fr"));
  const options =
    deferredQuery.length === 0
      ? countryOptions
      : countryOptions.filter((country) =>
          `${country.name} ${country.code} ${country.dialCode}`
            .toLocaleLowerCase("fr")
            .includes(deferredQuery),
        );

  const close = () => {
    setOpen(false);
    setQuery("");
  };

  return (
    <>
      <Pressable
        accessibilityHint="Ouvre la liste des pays"
        accessibilityLabel={`Pays sélectionné : ${selected.name}`}
        accessibilityRole="button"
        onPress={() => {
          setOpen(true);
        }}
        style={({ pressed }) => [styles.selector, pressed && styles.pressed]}
      >
        <Text style={styles.flag}>{countryFlag(selected.code)}</Text>
        <View style={styles.selectorText}>
          <Text style={styles.countryName}>{selected.name}</Text>
          <Text style={styles.metadata}>
            {selected.dialCode} · {selected.currencyCode}
          </Text>
        </View>
        <View accessibilityElementsHidden>
          <MansaIcon color={colors.textMuted} name="chevronDown" />
        </View>
      </Pressable>

      <Modal
        animationType="slide"
        onRequestClose={close}
        presentationStyle="pageSheet"
        visible={open}
      >
        <SafeAreaView style={styles.modal}>
          <View style={styles.modalHeader}>
            <View>
              <Text accessibilityRole="header" style={styles.modalTitle}>
                Choisir votre pays
              </Text>
              <Text style={styles.modalSubtitle}>
                Le pays adapte la devise, l’indicatif et les services disponibles.
              </Text>
            </View>
            <Pressable
              accessibilityLabel="Fermer"
              accessibilityRole="button"
              onPress={close}
              style={styles.close}
            >
              <MansaIcon color={colors.text} name="close" />
            </Pressable>
          </View>
          <View style={styles.searchShell}>
            <View accessibilityElementsHidden>
              <MansaIcon color={colors.textMuted} name="search" />
            </View>
            <TextInput
              autoCorrect={false}
              onChangeText={setQuery}
              placeholder="Rechercher un pays"
              placeholderTextColor={colors.textMuted}
              returnKeyType="search"
              style={styles.searchInput}
              value={query}
            />
          </View>
          <FlatList
            contentContainerStyle={styles.list}
            data={options}
            initialNumToRender={14}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(country) => country.code}
            ListEmptyComponent={<Text style={styles.empty}>Aucun pays trouvé.</Text>}
            renderItem={({ item }) => {
              const isSelected = item.code === selected.code;
              return (
                <Pressable
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => {
                    onSelect(item);
                    close();
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    isSelected && styles.optionSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.optionFlag}>{countryFlag(item.code)}</Text>
                  <View style={styles.optionText}>
                    <Text style={styles.optionName}>{item.name}</Text>
                    <Text style={styles.metadata}>
                      {item.dialCode} · {item.currencyCode}
                    </Text>
                  </View>
                  {isSelected ? <Text style={styles.check}>✓</Text> : null}
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  selector: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 72,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pressed: { opacity: 0.72 },
  flag: { fontSize: 30 },
  selectorText: { flex: 1, gap: 2 },
  countryName: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  metadata: { color: colors.textMuted, fontSize: typography.caption },
  chevron: { color: colors.text, fontSize: 24 },
  modal: { backgroundColor: colors.background, flex: 1 },
  modalHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: spacing.md,
    justifyContent: "space-between",
    padding: spacing.lg,
    paddingBottom: spacing.md,
  },
  modalTitle: { color: colors.text, fontSize: typography.heading, fontWeight: "900" },
  modalSubtitle: {
    color: colors.textMuted,
    fontSize: typography.caption,
    lineHeight: 20,
    marginTop: spacing.xs,
    maxWidth: 280,
  },
  close: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42,
  },
  closeText: { color: colors.text, fontSize: 26, lineHeight: 28 },
  searchShell: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    marginHorizontal: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  searchIcon: { color: colors.textMuted, fontSize: 22 },
  searchInput: { color: colors.text, flex: 1, fontSize: typography.body, padding: spacing.md },
  list: { gap: spacing.sm, padding: spacing.lg, paddingTop: spacing.md },
  option: {
    alignItems: "center",
    borderColor: "transparent",
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.md,
    minHeight: 64,
    paddingHorizontal: spacing.md,
  },
  optionSelected: { backgroundColor: colors.surfaceRaised, borderColor: colors.primary },
  optionFlag: { fontSize: 28 },
  optionText: { flex: 1, gap: 2 },
  optionName: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  check: { color: colors.accent, fontSize: 20, fontWeight: "900" },
  empty: { color: colors.textMuted, paddingVertical: spacing.xl, textAlign: "center" },
});
