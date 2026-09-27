import { useEffect, useState } from "react";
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
  const [loadedCountry, setLoadedCountry] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoadedCountry(null);
    setLegalName(""); setTaxIdentifier(""); setStreet(""); setCity(""); setPostalCode("");
    if (session === null || connectionState !== "online") return;
    const country = countryCode.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) return;
    setLoading(true); setFeedback(null);
    void (async () => {
    try {
      const profile = await getSubscriptionBillingProfile(session, country);
      if (cancelled) return;
      setLoadedCountry(country);
      if (profile === null) return;
      setLegalName(profile.legalName); setTaxIdentifier(profile.taxIdentifier ?? "");
      setStreet(typeof profile.address.street === "string" ? profile.address.street : "");
      setCity(typeof profile.address.city === "string" ? profile.address.city : "");
      setPostalCode(typeof profile.address.postalCode === "string" ? profile.address.postalCode : "");
    } catch (error) { if (!cancelled) setFeedback(error instanceof Error ? error.message : "Profil de facturation indisponible."); }
    finally { if (!cancelled) setLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [connectionState, countryCode, session]);

  const save = async () => {
    if (session === null || saving || loading || loadedCountry !== countryCode.trim().toUpperCase()) return;
    if (!/^[A-Za-z]{2}$/.test(countryCode.trim()) || legalName.trim().length === 0 || street.trim().length === 0 || city.trim().length === 0) {
      setFeedback("Le pays, le nom ou la raison sociale, l’adresse et la ville sont obligatoires."); return;
    }
    setSaving(true); setFeedback(null);
    try {
      await saveSubscriptionBillingProfile(session, {
        countryCode: countryCode.trim().toUpperCase(), legalName: legalName.trim(),
        taxIdentifier: taxIdentifier.trim() || null,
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
      <Field label="Pays ISO" editable={!saving} maxLength={2} value={countryCode} onChangeText={setCountryCode} />
      <Field label="Nom ou raison sociale" value={legalName} onChangeText={setLegalName} />
      <Field label="Identifiant fiscal (si applicable)" value={taxIdentifier} onChangeText={setTaxIdentifier} />
      <Field label="Adresse" value={street} onChangeText={setStreet} />
      <Field label="Ville" value={city} onChangeText={setCity} />
      <Field label="Code postal" value={postalCode} onChangeText={setPostalCode} />
    </GlassPanel>
    {feedback === null ? null : <Text accessibilityLiveRegion="polite" style={styles.feedback}>{feedback}</Text>}
    <ActionButton accessibilityHint="Enregistre les coordonnées pour les prochaines factures uniquement" disabled={loading || saving || loadedCountry !== countryCode.trim().toUpperCase()} onPress={() => void save()}>{saving ? "Enregistrement…" : "Enregistrer"}</ActionButton>
  </ScrollView>;
}

function Field({ label, ...input }: { label: string; editable?: boolean; maxLength?: number; value: string; onChangeText: (value: string) => void }) {
  return <View style={styles.field}><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} autoCapitalize="words" style={styles.input} {...input} /></View>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg }, title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  intro: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 }, card: { gap: spacing.md }, field: { gap: 6 },
  label: { color: colors.textMuted, fontSize: typography.caption, fontWeight: "700" }, input: { borderColor: colors.border, borderRadius: 12, borderWidth: 1, color: colors.text, fontSize: typography.body, padding: spacing.sm }, feedback: { color: colors.textMuted, fontSize: typography.body, lineHeight: 20 },
});
