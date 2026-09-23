import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { ClientRuntime } from "../api/client-session";
import {
  clearPendingMansaTransfer,
  loadPendingMansaTransfer,
  savePendingMansaTransfer,
} from "../api/pending-transfer";
import type { PendingMansaTransfer } from "../api/pending-transfer";
import {
  createMansaTransfer,
  createTransferIdempotencyKey,
  majorAmountToMinor,
  quoteMansaTransfer,
  reconfirmReviewedMansaTransfer,
  transferEstimatedCompletionLabel,
  transferStatusLabel,
} from "../api/transfers";
import type { ClientTransfer, MansaTransferQuote } from "../api/transfers";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import { GlassPanel } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function MansaTransferScreen({
  connectionState,
  initialRecipientHandle,
  onClearReviewedTransfer,
  reviewedTransfer,
  session,
}: ClientRuntime & {
  initialRecipientHandle: string | null;
  onClearReviewedTransfer: () => void;
  reviewedTransfer: ClientTransfer | null;
}) {
  const [recipientHandle, setRecipientHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [quote, setQuote] = useState<MansaTransferQuote | null>(null);
  const [completed, setCompleted] = useState<ClientTransfer | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [pendingTransfer, setPendingTransfer] = useState<PendingMansaTransfer | null>(null);
  const [walletCurrency, setWalletCurrency] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    let active = true;
    setLoading(true);
    getWalletContext(session)
      .then((wallet) => {
        if (active) setWalletCurrency(wallet.currencyCode);
      })
      .catch((caught: unknown) => {
        if (active)
          setError(caught instanceof Error ? caught.message : "Wallet impossible à charger.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [connectionState, session]);

  useEffect(() => {
    if (initialRecipientHandle !== null) setRecipientHandle(initialRecipientHandle);
  }, [initialRecipientHandle]);

  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    let active = true;
    void loadPendingMansaTransfer()
      .then((pending) => {
        if (active && pending?.senderWalletId === session.payerWalletId)
          setPendingTransfer(pending);
      })
      .catch(() => {
        // L’absence du stockage sécurisé ne doit jamais déclencher un nouveau débit.
      });
    return () => {
      active = false;
    };
  }, [connectionState, session]);

  if (session === null)
    return <ContentState message="Connectez-vous pour effectuer un transfert." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState message="Un transfert doit être vérifié et confirmé en ligne." state="empty" />
    );

  const reset = () => {
    setRecipientHandle("");
    setAmount("");
    setMessage("");
    setQuote(null);
    setCompleted(null);
    setIdempotencyKey("");
    setPendingTransfer(null);
    void clearPendingMansaTransfer();
    setError(null);
    onClearReviewedTransfer();
  };

  const previewReviewed = async () => {
    if (reviewedTransfer === null) return;
    setLoading(true);
    setError(null);
    try {
      const result = await quoteMansaTransfer(session, {
        senderWalletId: reviewedTransfer.senderWalletId,
        recipientHandle: reviewedTransfer.recipientHandle,
        amount: reviewedTransfer.amount,
      });
      setMessage(reviewedTransfer.message ?? "");
      setQuote(result);
      setIdempotencyKey(createTransferIdempotencyKey());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Nouveau devis impossible.");
    } finally {
      setLoading(false);
    }
  };

  const preview = async () => {
    const normalizedHandle = recipientHandle.trim().toLowerCase();
    if (!/^[a-z0-9_.-]{3,30}$/.test(normalizedHandle)) {
      setError("Saisissez un identifiant Mansa valide.");
      return;
    }
    if (walletCurrency === null) {
      setError("La devise du wallet n’est pas disponible.");
      return;
    }
    const amountMinor = majorAmountToMinor(amount, walletCurrency);
    if (amountMinor === null) {
      setError(`Saisissez un montant ${walletCurrency} valide et strictement positif.`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await quoteMansaTransfer(session, {
        senderWalletId: session.payerWalletId,
        recipientHandle: normalizedHandle,
        amount: amountMinor,
      });
      setQuote(result);
      setIdempotencyKey(createTransferIdempotencyKey());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Prévisualisation impossible.");
    } finally {
      setLoading(false);
    }
  };

  const confirm = async () => {
    if (quote === null || !quote.canProceed || idempotencyKey.length === 0) return;
    setLoading(true);
    setError(null);
    const pending: PendingMansaTransfer = {
      senderWalletId: quote.senderWallet.id,
      recipientHandle: quote.recipient.mansaIdentifier,
      amount: quote.amount,
      currencyCode: quote.currencyCode,
      countryCode: quote.countryCode,
      environment: quote.environment,
      idempotencyKey,
      ...(message.trim().length === 0 ? {} : { message: message.trim() }),
      ...(reviewedTransfer === null ? {} : { reviewedTransferId: reviewedTransfer.id }),
    };
    let stored = false;
    try {
      await savePendingMansaTransfer(pending);
      stored = true;
      const transfer =
        pending.reviewedTransferId === undefined
          ? await createMansaTransfer(session, pending)
          : await reconfirmReviewedMansaTransfer(session, pending.reviewedTransferId, pending);
      setPendingTransfer(null);
      setCompleted(transfer);
      void clearPendingMansaTransfer().catch(() => undefined);
    } catch (caught) {
      if (stored) setPendingTransfer(pending);
      setError(caught instanceof Error ? caught.message : "Transfert impossible à confirmer.");
    } finally {
      setLoading(false);
    }
  };

  const verifyPending = async () => {
    if (pendingTransfer === null) return;
    setLoading(true);
    setError(null);
    try {
      const transfer =
        pendingTransfer.reviewedTransferId === undefined
          ? await createMansaTransfer(session, pendingTransfer)
          : await reconfirmReviewedMansaTransfer(
              session,
              pendingTransfer.reviewedTransferId,
              pendingTransfer,
            );
      setPendingTransfer(null);
      setCompleted(transfer);
      void clearPendingMansaTransfer().catch(() => undefined);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "La vérification du transfert reste indisponible.",
      );
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <ContentState message="Vérification sécurisée par Mansa…" state="loading" />;
  if (completed !== null)
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          {completed.status === "UNDER_REVIEW" ? "Transfert en revue" : "Transfert confirmé"}
        </Text>
        <View style={styles.card}>
          <Text style={styles.amount}>
            {formatMinorAmount(completed.amount, completed.currencyCode)}
          </Text>
          <Text style={styles.body}>Destinataire : {completed.recipientHandle}</Text>
          <Text selectable style={styles.body}>
            Référence : {completed.publicReference}
          </Text>
          <Text style={styles.verified}>
            Statut confirmé par Mansa : {transferStatusLabel(completed.status)}
          </Text>
          {completed.status === "UNDER_REVIEW" ? (
            <Text style={styles.warning}>
              Aucun montant n’a été débité. Mansa vous notifiera de la décision de conformité.
            </Text>
          ) : null}
        </View>
        <ActionButton accessibilityHint="Prépare un nouveau transfert" onPress={reset}>
          Nouveau transfert
        </ActionButton>
      </View>
    );

  if (pendingTransfer !== null)
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Vérification du transfert en cours
        </Text>
        <Text style={styles.body}>
          Mansa vérifie le résultat avec la même référence sécurisée. Ne créez pas un nouveau
          transfert pendant cette vérification.
        </Text>
        <Text style={styles.body}>
          Montant : {formatMinorAmount(pendingTransfer.amount, pendingTransfer.currencyCode)}
        </Text>
        {error === null ? null : <ContentState message={error} state="error" />}
        <ActionButton
          accessibilityHint="Interroge Mansa avec la même référence pour vérifier le transfert"
          disabled={loading}
          onPress={() => void verifyPending()}
        >
          Vérifier le transfert
        </ActionButton>
      </View>
    );

  if (reviewedTransfer !== null && quote === null)
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Transfert approuvé
        </Text>
        <View style={styles.card}>
          <Text style={styles.amount}>
            {formatMinorAmount(reviewedTransfer.amount, reviewedTransfer.currencyCode)}
          </Text>
          <Text style={styles.body}>Destinataire : {reviewedTransfer.recipientHandle}</Text>
          <Text style={styles.warning}>
            Un nouveau devis et une nouvelle confirmation sont requis avant tout débit.
          </Text>
        </View>
        {error === null ? null : <ContentState message={error} state="error" />}
        <ActionButton
          accessibilityHint="Vérifie le nouveau devis du transfert approuvé"
          onPress={() => void previewReviewed()}
        >
          Obtenir le nouveau devis
        </ActionButton>
        <ActionButton
          accessibilityHint="Retourne au nouveau transfert"
          onPress={reset}
          variant="secondary"
        >
          Annuler
        </ActionButton>
      </View>
    );

  if (quote !== null)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Confirmer le transfert
        </Text>
        <View style={styles.card}>
          <Text style={styles.label}>Destinataire vérifié</Text>
          <Text style={styles.heading}>
            {quote.recipient.firstName} {quote.recipient.lastNameMasked}
          </Text>
          <Text selectable style={styles.body}>
            {quote.recipient.mansaIdentifier} · @{quote.recipient.username}
          </Text>
          <Text style={quote.recipient.verified ? styles.verified : styles.warning}>
            {quote.recipient.verified
              ? "Identité KYC vérifiée"
              : "Identité non vérifiée : le transfert ne peut pas être confirmé."}
          </Text>
        </View>
        <View style={styles.card}>
          <Text style={styles.label}>Montant</Text>
          <Text style={styles.amount}>{formatMinorAmount(quote.amount, quote.currencyCode)}</Text>
          <Text style={styles.body}>
            Frais : {formatMinorAmount(quote.feeAmount, quote.currencyCode)}
          </Text>
          {quote.taxAmount && quote.taxAmount !== "0" ? (
            <Text style={styles.body}>
              Dont taxes : {formatMinorAmount(quote.taxAmount, quote.currencyCode)}
            </Text>
          ) : null}
          <Text style={styles.body}>
            Total débité : {formatMinorAmount(quote.totalDebit, quote.currencyCode)}
          </Text>
          <Text style={styles.body}>
            Solde disponible :{" "}
            {formatMinorAmount(quote.senderWallet.availableBalance, quote.currencyCode)}
          </Text>
          <Text style={styles.body}>
            Exécution estimée : {transferEstimatedCompletionLabel(quote.estimatedCompletion)}
          </Text>
          {message.trim().length === 0 ? null : (
            <Text style={styles.body}>Motif : {message.trim()}</Text>
          )}
        </View>
        {!quote.recipient.verified ? (
          <ContentState
            message="Le bénéficiaire doit être vérifié avant la confirmation du transfert."
            state="error"
          />
        ) : quote.limitDecision === "UNDER_REVIEW" ? (
          <ContentState
            message="Ce transfert nécessite une revue de conformité. Aucun montant ne sera débité tant que cette revue n’est pas terminée."
            state="empty"
          />
        ) : quote.limitDecision === "REJECT" ? (
          <ContentState
            message="Ce transfert dépasse les plafonds applicables à votre compte."
            state="error"
          />
        ) : !quote.canProceed ? (
          <ContentState message="Le solde disponible ne permet pas ce transfert." state="error" />
        ) : null}
        <Text style={styles.warning}>
          Vérifiez le nom et l’identifiant du destinataire. La confirmation utilisera votre session
          Mansa authentifiée.
        </Text>
        {error === null ? null : <ContentState message={error} state="error" />}
        <ActionButton
          accessibilityHint="Confirme et exécute le transfert affiché"
          disabled={!quote.canProceed || !quote.recipient.verified}
          onPress={() => void confirm()}
        >
          Confirmer le transfert
        </ActionButton>
        <ActionButton
          accessibilityHint="Retourne à la saisie sans effectuer de transfert"
          onPress={() => {
            setQuote(null);
            setIdempotencyKey("");
            setError(null);
          }}
          variant="secondary"
        >
          Modifier
        </ActionButton>
      </ScrollView>
    );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <GlassPanel>
        <Text accessibilityRole="header" style={styles.title}>
          Envoyer à un compte Mansa
        </Text>
        <Text style={styles.body}>
          Le bénéficiaire, le solde et les frais seront vérifiés avant toute confirmation.
        </Text>
      </GlassPanel>
      <Text style={styles.label}>Identifiant Mansa ou nom d’utilisateur</Text>
      <TextInput
        accessibilityLabel="Identifiant du destinataire"
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={setRecipientHandle}
        placeholder="mansa_… ou utilisateur"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={recipientHandle}
      />
      <Text style={styles.label}>Montant en {walletCurrency ?? "devise du wallet"}</Text>
      <TextInput
        accessibilityLabel={`Montant du transfert en ${walletCurrency ?? "devise du wallet"}`}
        keyboardType="decimal-pad"
        onChangeText={setAmount}
        placeholder="Ex. 5 000,00"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={amount}
      />
      <Text style={styles.label}>Motif facultatif</Text>
      <TextInput
        accessibilityLabel="Motif du transfert"
        maxLength={280}
        onChangeText={setMessage}
        placeholder="Motif"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={message}
      />
      <ActionButton
        accessibilityHint="Vérifie le transfert sans débiter le wallet"
        onPress={() => void preview()}
      >
        Prévisualiser
      </ActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  amount: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  warning: { color: colors.primary, fontSize: typography.body, lineHeight: 22 },
  verified: { color: colors.focus, fontSize: typography.caption, fontWeight: "800" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    padding: spacing.md,
  },
});
