import { useState } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { ClientModal as Modal } from "./ClientModal";
import { GlassActionButton, MotionPressable } from "@mansa/mobile-ui";
import { MansaIcon } from "./MansaIcon";
import { colors, radius, spacing, typography } from "../theme/tokens";

/** A localized native date selection control; API values remain ISO timestamps. */
export function DateField({
  accessibilityLabel,
  disabled = false,
  minimumDate,
  onChange,
  value,
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  minimumDate?: Date | undefined;
  onChange: (value: string) => void;
  value: string;
}) {
  const [open, setOpen] = useState(false);
  const selectedDate = parseDate(value) ?? new Date();
  const minimumDateProps = minimumDate === undefined ? {} : { minimumDate };
  const displayValue =
    value.trim() === ""
      ? "Choisir une date"
      : new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(selectedDate);

  const update = (date: Date | undefined) => {
    if (!disabled && date !== undefined) onChange(date.toISOString());
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{accessibilityLabel}</Text>
      <MotionPressable
        disabled={disabled}
        accessibilityHint="Ouvre le calendrier"
        accessibilityLabel={accessibilityLabel}
        onPress={() => {
          setOpen(true);
        }}
        style={styles.field}
      >
        <Text style={[styles.value, value.trim() === "" ? styles.placeholder : null]}>
          {displayValue}
        </Text>
        <MansaIcon color={colors.textMuted} name="calendar" size={19} />
      </MotionPressable>
      {open && Platform.OS !== "ios" ? (
        <DateTimePicker
          {...minimumDateProps}
          mode="date"
          onDismiss={() => {
            setOpen(false);
          }}
          onValueChange={(_event, date) => {
            update(date);
          }}
          value={selectedDate}
        />
      ) : null}
      {open && Platform.OS === "ios" ? (
        <Modal
          animationType="fade"
          onRequestClose={() => {
            setOpen(false);
          }}
          transparent
          visible
        >
          <Pressable
            onPress={() => {
              setOpen(false);
            }}
            style={styles.scrim}
          >
            <Pressable
              onPress={(event) => {
                event.stopPropagation();
              }}
              style={styles.sheet}
            >
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>{accessibilityLabel}</Text>
                <GlassActionButton
                  accessibilityLabel="Fermer le calendrier"
                  onPress={() => {
                    setOpen(false);
                  }}
                >
                  <MansaIcon color={colors.text} name="close" size={18} />
                </GlassActionButton>
              </View>
              <DateTimePicker
                display="inline"
                {...minimumDateProps}
                mode="date"
                onValueChange={(_event, date) => {
                  update(date);
                }}
                value={selectedDate}
              />
              <MotionPressable
                onPress={() => {
                  setOpen(false);
                }}
                style={styles.doneButton}
              >
                <Text style={styles.doneText}>Terminé</Text>
              </MotionPressable>
            </Pressable>
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

function parseDate(value: string): Date | null {
  if (value.trim() === "") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  label: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" },
  field: {
    alignItems: "center",
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 50,
    paddingHorizontal: spacing.md,
  },
  value: { color: colors.text, fontSize: typography.body, fontWeight: "700" },
  placeholder: { color: colors.textMuted, fontWeight: "500" },
  scrim: {
    backgroundColor: "rgba(0, 0, 0, 0.44)",
    flex: 1,
    justifyContent: "flex-end",
    padding: spacing.sm,
  },
  sheet: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
  },
  sheetHeader: { alignItems: "center", flexDirection: "row", justifyContent: "space-between" },
  sheetTitle: { color: colors.text, fontSize: typography.body, fontWeight: "800" },
  doneButton: {
    alignItems: "center",
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
    justifyContent: "center",
    marginTop: spacing.sm,
    minHeight: 46,
  },
  doneText: { color: colors.primaryText, fontSize: typography.body, fontWeight: "800" },
});
