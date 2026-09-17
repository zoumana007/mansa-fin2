import { useEffect, useRef, useState, type RefObject } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import { ActionButton } from "./ActionButton";
import type { ClientSession } from "../api/client-session";
import { setClientTransactionNote, type ClientTransactionNote } from "../api/transaction-notes";
import {
  addClientTransactionTag,
  removeClientTransactionTag,
  type ClientTransactionTag,
} from "../api/transaction-tags";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function TransactionAnnotationsEditor({
  session,
  transactionId,
  mode,
  initialNote,
  tags,
  onNote,
  onTags,
  onBack,
  backAction,
}: {
  session: ClientSession;
  transactionId: string;
  mode: "note" | "tags";
  initialNote: string;
  tags: ClientTransactionTag[];
  onNote: (note: ClientTransactionNote) => void;
  onTags: (tags: ClientTransactionTag[]) => void;
  onBack: () => void;
  backAction: RefObject<(() => void) | null>;
}) {
  const [draft, setDraft] = useState(mode === "note" ? initialNote : "");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const active = useRef(true);
  const lock = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    backAction.current = () => {
      if (lock.current) return;
      if (saved || draft === (mode === "note" ? initialNote : "")) {
        onBack();
        return;
      }
      Alert.alert("Abandonner les modifications ?", "La saisie non enregistrée sera perdue.", [
        { text: "Continuer", style: "cancel" },
        { text: "Abandonner", style: "destructive", onPress: onBack },
      ]);
    };
    return () => {
      backAction.current = null;
    };
  }, [backAction, draft, initialNote, mode, onBack, saved]);

  const run = async (operation: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setMessage(null);
    setSaved(false);
    try {
      await operation();
      if (active.current) setSaved(true);
    } catch (caught) {
      if (active.current)
        setMessage(caught instanceof Error ? caught.message : "Modification impossible.");
    } finally {
      lock.current = false;
      if (active.current) setPending(false);
    }
  };

  const submit = () => {
    const normalized = draft.normalize("NFC").trim();
    if (normalized.length === 0 || normalized.length > (mode === "note" ? 1000 : 80)) return;
    void run(async () => {
      if (mode === "note") {
        const note = await setClientTransactionNote(session, transactionId, normalized);
        if (active.current) {
          onNote(note);
          setDraft(note.body);
        }
      } else {
        const tag = await addClientTransactionTag(session, transactionId, normalized);
        if (active.current) {
          onTags([...tags.filter((item) => item.id !== tag.id), tag]);
          setDraft("");
        }
      }
    });
  };

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        {mode === "note" ? "Note personnelle" : "Mes tags"}
      </Text>
      <GlassPanel>
        <TextInput
          accessibilityLabel={mode === "note" ? "Note personnelle" : "Nouveau tag"}
          multiline={mode === "note"}
          maxLength={mode === "note" ? 1000 : 80}
          value={draft}
          editable={!pending}
          style={styles.input}
          placeholder={mode === "note" ? "Ajouter une note" : "Ajouter un tag"}
          placeholderTextColor={colors.textMuted}
          onChangeText={(value) => {
            setDraft(value);
            setSaved(false);
          }}
        />
        <ActionButton
          accessibilityHint={
            mode === "note" ? "Enregistre votre note privée" : "Ajoute un tag à cette transaction"
          }
          disabled={pending || draft.trim().length === 0}
          onPress={submit}
        >
          {pending ? "Enregistrement…" : "Enregistrer"}
        </ActionButton>
      </GlassPanel>
      {mode !== "tags"
        ? null
        : tags.map((tag) => (
            <GlassPanel key={tag.id}>
              <Text style={styles.body}>{tag.tag}</Text>
              <ActionButton
                accessibilityHint={`Supprime le tag ${tag.tag}`}
                variant="secondary"
                disabled={pending}
                onPress={() => {
                  void run(async () => {
                    await removeClientTransactionTag(session, transactionId, tag.tag);
                    if (active.current) onTags(tags.filter((item) => item.id !== tag.id));
                  });
                }}
              >
                Supprimer
              </ActionButton>
            </GlassPanel>
          ))}
      {message === null ? null : (
        <Text accessibilityRole="alert" style={styles.body}>
          {message}
        </Text>
      )}
      {!saved ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Modification enregistrée.
        </Text>
      )}
      <ActionButton
        accessibilityHint="Retourne au détail de la transaction"
        variant="secondary"
        disabled={pending}
        onPress={() => {
          backAction.current?.();
        }}
      >
        Retour au détail
      </ActionButton>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  title: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body },
  input: {
    color: colors.text,
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
});
