import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import type { ClientProfile } from "../api/profile";
import { saveClientProfile } from "../api/profile";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { createDocumentRequestGate } from "../utils/document-request-gate";

const profileTheme = clientSpaceThemes.home;

type ProfileEditorProps = ClientRuntime & {
  initialProfile: ClientProfile | null;
  onBack: () => void;
  onSaved: (profile: ClientProfile) => void;
};

export function ProfileEditorScreen(props: ProfileEditorProps) {
  return (
    <ProfileEditorContent
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function ProfileEditorContent({
  initialProfile,
  onBack,
  onSaved,
  connectionState,
  session,
}: ProfileEditorProps) {
  const [firstName, setFirstName] = useState(initialProfile?.firstName ?? "");
  const [lastName, setLastName] = useState(initialProfile?.lastName ?? "");
  const [username, setUsername] = useState(initialProfile?.username ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [requests] = useState(createDocumentRequestGate);
  const active = useRef<symbol | null>(null);
  useEffect(() => {
    setSaving(false);
    return () => {
      requests.invalidate();
      active.current = null;
    };
  }, [requests, session, connectionState]);

  const save = async () => {
    if (session === null || connectionState !== "online" || active.current !== null) return;
    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{2,29}$/.test(normalizedUsername)) {
      setError("L’identifiant doit contenir 3 à 30 lettres minuscules, chiffres ou underscores.");
      return;
    }
    if (firstName.trim().length === 0 || lastName.trim().length === 0) {
      setError("Le prénom et le nom sont obligatoires.");
      return;
    }
    const operation = Symbol();
    active.current = operation;
    const current = requests.begin("profile");
    setSaving(true);
    setError(null);
    try {
      const profile = await saveClientProfile(session, {
        username: normalizedUsername,
        firstName,
        lastName,
      });
      if (!current()) return;
      onSaved(profile);
      onBack();
    } catch (caught) {
      if (current())
        setError(
          caught instanceof Error ? caught.message : "Le profil ne peut pas être enregistré.",
        );
    } finally {
      if (active.current === operation) {
        active.current = null;
        if (current()) setSaving(false);
      }
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <GlassPanel accentColor={profileTheme.accent} style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>
          {initialProfile === null ? "Créer mon profil" : "Modifier mon profil"}
        </Text>
        <Text style={styles.body}>
          Cet identifiant public permet aux autres utilisateurs de vous retrouver sans exposer vos
          données de connexion.
        </Text>
      </GlassPanel>
      <TextInput
        accessibilityLabel="Prénom"
        editable={!saving}
        autoComplete="given-name"
        onChangeText={setFirstName}
        placeholder="Prénom"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={firstName}
      />
      <TextInput
        accessibilityLabel="Nom"
        editable={!saving}
        autoComplete="family-name"
        onChangeText={setLastName}
        placeholder="Nom"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={lastName}
      />
      <TextInput
        accessibilityLabel="Identifiant public Mansa"
        editable={!saving}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={30}
        onChangeText={setUsername}
        placeholder="identifiant_mansa"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={username}
      />
      <ActionButton
        accessibilityHint="Enregistre le profil public auprès de Mansa"
        disabled={connectionState !== "online" || saving}
        onPress={() => void save()}
      >
        {saving ? "Enregistrement…" : "Enregistrer"}
      </ActionButton>
      {connectionState !== "online" ? (
        <ContentState message="Une connexion est requise pour modifier le profil." state="empty" />
      ) : null}
      {error === null ? null : <ContentState message={error} state="error" />}
      <ActionButton
        accessibilityHint="Revient au profil"
        onPress={() => {
          requests.invalidate();
          onBack();
        }}
        variant="secondary"
      >
        Annuler
      </ActionButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: profileTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
  intro: { gap: spacing.sm },
});
