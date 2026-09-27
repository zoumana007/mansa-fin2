import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";

import type { ClientRuntime } from "../api/client-session";
import { getSubscriptionBillingProfile, saveSubscriptionBillingProfile } from "../api/subscription-billing-profile";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, spacing, typography } from "../theme/tokens";

const theme = clientSpaceThemes.home;

export function SubscriptionBillingProfileScreen({ connectionState, onBack, session }: ClientRuntime & { onBack: () => void }) {
  const [countryCode, setCountryCode] = useState("ML");
  const [legalName, setLegalName] = useState("");
  const [taxIdentifier, setTaxIdentifier] = useState("");
  const [street, setStreet] = useState("");
  const [city, setCity] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    setLoading(true); setFeedback(null);
    try {
      const profile = await getSubscriptionBillingProfile(session, countryCode.trim().toUpperCase());
      if (profile === null) return;
      setLegalName(profile.legalName); setTaxIdentifier(profile.taxIdentifier ?? "");
      setStreet(typeof profile.address.street === "string" ? profile.address.street : "");
      setCity(typeof profile.address.city === "string" ? profile.address.city : "");
      setPostalCode(typeof profile.address.postalCode === "string" ? profile.address.postalCode : "");
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Profil de facturation indisponible."); }
    finally { setLoading(false); }
  }, [connectionState, countryCode, session]);
  useEffect(() => { void load(); }, [load]);

  const save = async () => {
    if (session === null) return;
    if (!/^[A-Za-z]{2}$/.test(countryCode.trim()) || legalName.trim().length === 0 || street.trim().length === 0 || city.trim().length === 0) {
      setFeedback("Le pays, le nom ou la raison sociale, l’adresse et la ville sont obligatoires."); return;
    }
    setSaving(true); setFeedback(null);
    try {
      await saveSubscriptionBillingProfile(session, {
        countryCode: countryCode.trim().toUpperCase(), legalName: legalName.trim(),
        ...(taxIdentifier.trim() === "" ? {} : { taxIdentifier: taxIdentifier.trim() }),
        address: { street: street.trim(), city: city.trim(), postalCode: postalCode.trim(), countryCode: countryCode.trim().toUpperCase() },
      });
      setFeedback("Vos informations seront utilisées uniquement pour vos prochaines factures.");
    } catch (error) { setFeedback(error instanceof Error ? error.message : "Enregistrement impossible."); }
    finally { setSaving(false); }
  };

  if (session === null || connectionState !== "online") return <ContentState message="Connectez-vous pour gérer vos coordonnées de facturation." state="empty" />;
  return <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
    <Text accessibilityRole="header" style={styles.title}>Coordonnées de facturation</Text>
    <Text style={styles.intro}>Elles figurent uniquement sur les prochaines factures d’abonnement. Les factures déjà émises restent inchangées.</Text>
    <ActionButton accessibilityHint="Retourne au profil Mansa" onPress={onBack} variant="secondary">Retour</ActionButton>
    <GlassPanel accentColor={theme.accent} style={styles.card}>
      <Field label="Pays ISO" maxLength={2} value={countryCode} onChangeText={setCountryCode} />
      <Field label="Nom ou raison sociale" value={legalName} onChangeText={setLegalName} />
      <Field label="Identifiant fiscal (si applicable)" value={taxIdentifier} onChangeText={setTaxIdentifier} />
      <Field label="Adresse" value={street} onChangeText={setStreet} />
      <Field label="Ville" value={city} onChangeText={setCity} />
      <Field label="Code postal" value={postalCode} onChangeText={setPostalCode} />
    </GlassPanel>
    {feedback === null ? null : <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
    <ActionButton accessibilityHint="Enregistre les coordonnées pour les prochaines factures uniquement" disabled={loading || saving} onPress={() => void save()}>{saving ? "Enregistrement…" : "Enregistrer"}</ActionButton>
  </ScrollView>;
}

function Field({ label, ...input }: { label: string; maxLength?: number; value: string; onChangeText: (value: string) => void }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} autoCapitalize="words" onChangeText={input.onChangeText} style={styles.input} value={input.value} {...(input.maxLength === undefined ? {} : { maxLength: input.maxLength })} /></View>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg }, title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  intro: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 }, card: { gap: spacing.md }, field: { gap: 6 },
  label: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" }, input: { borderColor: colors.border, borderRadius: 12, borderWidth: 1, color: colors.text, fontSize: typography.body, padding: spacing.sm }, feedback: { color: colors.textMuted, fontSize: typography.body, lineHeight: 20 },
});
