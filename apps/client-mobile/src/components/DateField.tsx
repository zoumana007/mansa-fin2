import { useState } from "react";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { ClientModal as Modal } from "./ClientModal";
import { GlassActionButton, GlassPanel, MotionPressable } from "@mansa/mobile-ui";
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
  const [draft, setDraft] = useState<Date | null>(null);
  const selectedDate = parseDate(value) ?? new Date();
  const pickerDate = draft ?? selectedDate;
  const formattedDraft = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(pickerDate);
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
        accessibilityLabel={`${accessibilityLabel}, ${displayValue}`}
        accessibilityState={{ expanded: open, disabled }}
        onPress={() => {
          setDraft(minimumDate && selectedDate < minimumDate ? minimumDate : selectedDate);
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
            setOpen(false);
          }}
          value={pickerDate}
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
              <GlassPanel accentColor={colors.primary} style={styles.sheetHeader}>
                <View style={styles.sheetCopy}>
                  <Text accessibilityRole="header" style={styles.sheetTitle}>
                    {accessibilityLabel}
                  </Text>
                  <Text style={styles.preview}>{formattedDraft}</Text>
                </View>
                <GlassActionButton
                  accessibilityLabel="Fermer le calendrier"
                  onPress={() => {
                    setOpen(false);
                  }}
                >
                  <MansaIcon color={colors.text} name="close" size={18} />
                </GlassActionButton>
              </GlassPanel>
              <DateTimePicker
                display="inline"
                themeVariant="dark"
                accentColor={colors.primary}
                {...minimumDateProps}
                mode="date"
                onValueChange={(_event, date) => {
                  if (date) setDraft(date);
                }}
                value={pickerDate}
              />
              <MotionPressable
                onPress={() => {
                  update(pickerDate);
                  setOpen(false);
                }}
                style={styles.doneButton}
              >
                <Text style={styles.doneText}>Confirmer la date</Text>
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
    gap: spacing.sm,
  },
  sheetHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: spacing.sm,
    padding: spacing.sm,
  },
  sheetCopy: { flex: 1, gap: spacing.xs },
  preview: { color: colors.textMuted, fontSize: typography.caption },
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
