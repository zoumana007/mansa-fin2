import { StyleSheet, Text, View } from "react-native";
import { MotionPressable } from "@mansa/mobile-ui";
import { DateField } from "./DateField";
import { colors, radius, spacing } from "../theme/tokens";
import {
  budgetPeriodOptions,
  changeBudgetPeriodDate,
  selectBudgetPeriod,
  type BudgetPeriodDraft,
} from "../utils/budget-period";

export function BudgetPeriodPicker({
  value,
  disabled,
  onChange,
}: {
  value: BudgetPeriodDraft;
  disabled: boolean;
  onChange: (next: BudgetPeriodDraft) => void;
}) {
  const custom = value.kind === "CUSTOM";
  const description = custom
    ? "Les dates inchangées gardent leurs horaires. Modifier une date choisit le début ou la fin de cette journée."
    : value.kind === "WEEK"
      ? "Du lundi au dimanche de la date choisie."
      : value.kind === "MONTH"
        ? "Le mois civil de la date choisie."
        : "Le trimestre civil de la date choisie : janvier–mars, avril–juin, juillet–septembre ou octobre–décembre.";
  const formatter = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" });
  return (
    <View style={{ gap: spacing.sm }}>
      <Text accessibilityRole="header" style={{ color: colors.text }}>
        Période
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
        {budgetPeriodOptions.map((option) => (
          <MotionPressable
            key={option.value}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ selected: value.kind === option.value, disabled }}
            accessibilityHint={`Choisit une période ${option.label.toLowerCase()} sans créer de renouvellement automatique`}
            style={[styles.option, value.kind === option.value ? styles.selected : null]}
            onPress={() => {
              if (!disabled) onChange(selectBudgetPeriod(value, option.value));
            }}
          >
            <Text style={{ color: colors.text }}>{option.label}</Text>
          </MotionPressable>
        ))}
      </View>
      <Text style={{ color: colors.textMuted }}>{description}</Text>
      <DateField
        disabled={disabled}
        accessibilityLabel={custom ? "Début de période" : "Date dans la période"}
        value={custom ? value.periodStart : value.anchor}
        onChange={(date) => {
          if (!disabled) onChange(changeBudgetPeriodDate(value, "start", date));
        }}
      />
      {!custom ? null : (
        <DateField
          disabled={disabled}
          accessibilityLabel="Fin de période"
          minimumDate={new Date(value.periodStart)}
          value={value.periodEnd}
          onChange={(date) => {
            if (!disabled) onChange(changeBudgetPeriodDate(value, "end", date));
          }}
        />
      )}
      <Text accessibilityLiveRegion="polite" style={{ color: colors.text }}>
        {formatter.format(new Date(value.periodStart))} —{" "}
        {formatter.format(new Date(value.periodEnd))}
      </Text>
      {Date.parse(value.periodEnd) > Date.parse(value.periodStart) ? null : (
        <Text accessibilityLiveRegion="polite" style={{ color: colors.danger }}>
          La date de fin ne peut pas précéder la date de début.
        </Text>
      )}
      <Text style={{ color: colors.textMuted }}>
        Dates dans le fuseau de cet appareil au moment du choix. Ce budget ne se renouvelle pas
        automatiquement.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  option: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    justifyContent: "center",
  },
  selected: { backgroundColor: colors.surfaceRaised, borderColor: colors.text },
});
