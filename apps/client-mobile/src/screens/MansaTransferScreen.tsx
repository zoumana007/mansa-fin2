import { useEffect, useRef, useState } from "react";
import { Animated, Easing, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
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
  getClientTransfer,
  majorAmountToMinor,
  quoteMansaTransfer,
  reconcileMansaTransfer,
  reconfirmReviewedMansaTransfer,
  transferEstimatedCompletionLabel,
  TransferApiError,
} from "../api/transfers";
import type { ClientTransfer, MansaTransferQuote } from "../api/transfers";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import { useReducedMotion } from "@mansa/mobile-ui";
import { ActionButton as SharedActionButton } from "@mansa/mobile-ui/action-button";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { OperationReceiptPdfButton } from "../components/OperationReceiptPdfButton";
import { OperationReceiptPreviewButton } from "../components/OperationReceiptPreviewButton";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import {
  assertTransferMatchesIntent,
  confirmedTransferReceipt,
  describeTransferOutcome,
} from "../utils/transfer-outcome";

type Props = ClientRuntime & {
  initialRecipientHandle: string | null;
  onClearReviewedTransfer: () => void;
  onOpenHistory: () => void;
  reviewedTransfer: ClientTransfer | null;
};

export function MansaTransferScreen(props: Props) {
  return (
    <MansaTransferJourney
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function MansaTransferJourney({
  connectionState,
  initialRecipientHandle,
  onClearReviewedTransfer,
  onOpenHistory,
  reviewedTransfer,
  session,
}: Props) {
  const [recipientHandle, setRecipientHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [message, setMessage] = useState("");
  const [quote, setQuote] = useState<MansaTransferQuote | null>(null);
  const [completed, setCompleted] = useState<ClientTransfer | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [pendingTransfer, setPendingTransfer] = useState<PendingMansaTransfer | null>(null);
  const [walletCurrency, setWalletCurrency] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [notFoundOnServer, setNotFoundOnServer] = useState(false);
  const [legacyPending, setLegacyPending] = useState(false);
  const submitting = useRef(false);
  const activeQuote = useRef<symbol | null>(null);
  const apiBaseUrl = session?.apiBaseUrl;
  const payerWalletId = session?.payerWalletId;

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
    setQuote(null);
    setIdempotencyKey("");
    setQuoting(false);
    return () => {
      activeQuote.current = null;
    };
  }, [session, connectionState, initialRecipientHandle, reviewedTransfer?.id]);

  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    void loadPendingMansaTransfer({ apiBaseUrl, payerWalletId })
      .then((pending) => {
        if (active) {
          setPendingTransfer(pending?.command ?? null);
          setLegacyPending(pending?.legacy ?? false);
          setRestored(true);
        }
      })
      .catch(() => {
        if (active) setError("Impossible de vérifier les transferts en attente sur cet appareil.");
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId]);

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
    setError(null);
    onClearReviewedTransfer();
  };
  const invalidateDraftQuote = () => {
    activeQuote.current = null;
    setQuoting(false);
  };

  const requestQuote = async (
    command: Parameters<typeof quoteMansaTransfer>[1],
    reviewedMessage?: string,
  ) => {
    if (loading || activeQuote.current !== null || submitting.current) return;
    const operation = Symbol();
    activeQuote.current = operation;
    setQuoting(true);
    setError(null);
    try {
      const result = await quoteMansaTransfer(session, command);
      if (activeQuote.current !== operation) return;
      if (reviewedMessage !== undefined) setMessage(reviewedMessage);
      setQuote(result);
      setIdempotencyKey(createTransferIdempotencyKey());
    } catch (caught) {
      if (activeQuote.current === operation)
        setError(caught instanceof Error ? caught.message : "Prévisualisation impossible.");
    } finally {
      if (activeQuote.current === operation) {
        activeQuote.current = null;
        setQuoting(false);
      }
    }
  };
  const previewReviewed = async () => {
    if (reviewedTransfer === null || !restored) return;
    await requestQuote(
      {
        senderWalletId: reviewedTransfer.senderWalletId,
        recipientHandle: reviewedTransfer.recipientHandle,
        amount: reviewedTransfer.amount,
      },
      reviewedTransfer.message ?? "",
    );
  };

  const preview = async () => {
    if (!restored) return;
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
    await requestQuote({
      senderWalletId: session.payerWalletId,
      recipientHandle: normalizedHandle,
      amount: amountMinor,
    });
  };

  const submit = async (
    pending: PendingMansaTransfer,
    restore: boolean,
    transferId?: string,
    readOnly = false,
  ) => {
    if (submitting.current || (legacyPending && !readOnly)) return;
    submitting.current = true;
    setLoading(true);
    setError(null);
    setNotFoundOnServer(false);
    let stored = restore;
    try {
      if (!restore) {
        await savePendingMansaTransfer(session, pending);
        stored = true;
      }
      const { reviewedTransferId, ...command } = pending;
      const transfer =
        transferId !== undefined
          ? await getClientTransfer(session, transferId)
          : readOnly
            ? (await reconcileMansaTransfer(session, pending)).transfer
            : reviewedTransferId === undefined
              ? await createMansaTransfer(session, command)
              : await reconfirmReviewedMansaTransfer(session, reviewedTransferId, command);
      if (transfer === null) {
        setNotFoundOnServer(true);
        return;
      }
      assertTransferMatchesIntent(transfer, pending);
      if (transferId !== undefined && transfer.id !== transferId)
        throw new Error("La référence de suivi ne correspond pas au transfert.");
      const outcome = describeTransferOutcome(transfer);
      if (outcome.acknowledged) {
        try {
          await clearPendingMansaTransfer(session, pending, legacyPending);
          setPendingTransfer(null);
          setLegacyPending(false);
        } catch {
          setPendingTransfer(pending);
          setError(
            "Le statut est confirmé par Mansa, mais la copie locale n’a pas pu être clôturée. Actualisez le statut sans renvoyer le transfert.",
          );
        }
      } else setPendingTransfer(pending);
      setCompleted(transfer);
    } catch (caught) {
      if (
        stored &&
        !restore &&
        caught instanceof TransferApiError &&
        caught.status === 409 &&
        caught.code === "TRANSFER_QUOTE_CHANGED"
      ) {
        try {
          await clearPendingMansaTransfer(session, pending);
          setPendingTransfer(null);
          setQuote(null);
          setIdempotencyKey("");
          setError("Le total a changé. Consultez un nouveau devis avant de confirmer.");
          return;
        } catch {
          // Keep the original record locked when secure storage cannot be cleared.
        }
      }
      if (stored) setPendingTransfer(pending);
      else {
        try {
          const existing = await loadPendingMansaTransfer(session);
          setPendingTransfer(existing?.command ?? null);
          setLegacyPending(existing?.legacy ?? false);
        } catch {
          setRestored(false);
        }
      }
      setError(caught instanceof Error ? caught.message : "Transfert impossible à confirmer.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  const confirm = async () => {
    if (
      !restored ||
      pendingTransfer !== null ||
      quote === null ||
      !quote.canProceed ||
      !quote.recipient.verified ||
      !/^[1-9]\d{0,38}$/.test(quote.totalDebit) ||
      idempotencyKey.length === 0
    )
      return;
    await submit(
      {
        senderWalletId: quote.senderWallet.id,
        recipientHandle: reviewedTransfer?.recipientHandle ?? quote.recipient.mansaIdentifier,
        amount: quote.amount,
        currencyCode: quote.currencyCode,
        countryCode: quote.countryCode,
        environment: quote.environment,
        idempotencyKey,
        expectedTotalDebit: quote.totalDebit,
        ...(message.trim().length === 0 ? {} : { message: message.trim() }),
        ...(reviewedTransfer === null ? {} : { reviewedTransferId: reviewedTransfer.id }),
      },
      false,
    );
  };

  const verifyPending = async () => {
    if (pendingTransfer === null) return;
    await submit(pendingTransfer, true, completed?.id, true);
  };

  if (loading) return <ContentState message="Vérification sécurisée par Mansa…" state="loading" />;
  if (completed !== null) {
    const outcome = describeTransferOutcome(completed);
    const receipt = confirmedTransferReceipt(completed);
    return (
      <ScrollView contentContainerStyle={styles.container}>
        {outcome.tone === "success" ? <ConfirmedTransferMark key={completed.id} /> : null}
        <Text accessibilityRole="header" style={styles.title}>
          {outcome.title}
        </Text>
        <View style={styles.card}>
          <Text style={styles.amount}>
            {formatMinorAmount(completed.amount, completed.currencyCode)}
          </Text>
          <Text style={styles.body}>Destinataire : {completed.recipientHandle}</Text>
          <Text selectable style={styles.body}>
            Référence : {completed.publicReference}
          </Text>
          {receipt === null ? null : (
            <Text selectable style={styles.body}>
              Reçu : {receipt.reference}
            </Text>
          )}
          <Text
            accessibilityLiveRegion="polite"
            style={
              outcome.tone === "success"
                ? styles.success
                : outcome.tone === "error"
                  ? styles.failure
                  : styles.body
            }
          >
            {outcome.detail}
          </Text>
        </View>
        {receipt === null ? null : (
          <>
            <OperationReceiptPreviewButton
              key={`view-${receipt.id}`}
              session={session}
              identity={{
                ...receipt,
                kind: "TRANSFER",
                operationReference: completed.publicReference,
                amount: completed.amount,
                currencyCode: completed.currencyCode,
              }}
            />
            <OperationReceiptPdfButton session={session} kind="TRANSFER" receiptId={receipt.id} />
          </>
        )}
        {error === null ? null : <ContentState message={error} state="error" />}
        {outcome.acknowledged && pendingTransfer === null ? (
          <ActionButton accessibilityHint="Prépare un nouveau transfert" onPress={reset}>
            Nouveau transfert
          </ActionButton>
        ) : (
          <ActionButton
            accessibilityHint="Lit le statut de ce transfert sans demander un nouveau débit"
            disabled={pendingTransfer === null}
            onPress={() => void verifyPending()}
          >
            Actualiser le statut
          </ActionButton>
        )}
        <ActionButton
          accessibilityHint="Consulte le statut et les reçus disponibles dans l’historique"
          onPress={onOpenHistory}
          variant="secondary"
        >
          Voir l’historique
        </ActionButton>
      </ScrollView>
    );
  }

  if (pendingTransfer !== null)
    return (
      <View style={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Vérification du transfert en cours
        </Text>
        <Text style={styles.body}>
          Vérifiez d’abord si Mansa a reçu le transfert. Cette vérification ne lance aucun débit.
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
        {notFoundOnServer && legacyPending ? (
          <Text style={styles.body}>
            Ce virement a été enregistré avant la mise à jour et son serveur d’origine est inconnu.
            Il n’a pas été renvoyé. Vérifiez votre historique ou contactez l’assistance Mansa.
          </Text>
        ) : null}
        {notFoundOnServer && !legacyPending ? (
          <>
            <Text style={styles.body}>
              Transfert pas encore retrouvé. Aucun ordre n’a été renvoyé.
            </Text>
            <ActionButton
              accessibilityHint="Renvoie uniquement le transfert déjà confirmé avec sa clé d’origine"
              onPress={() => void submit(pendingTransfer, true)}
              variant="secondary"
            >
              Renvoyer le transfert d’origine
            </ActionButton>
          </>
        ) : null}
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
          disabled={!restored || quoting}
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
      <ScrollView contentContainerStyle={styles.draft} indicatorStyle="white">
        <Text accessibilityRole="header" style={styles.title}>
          Confirmer le transfert
        </Text>
        <View style={styles.reviewSection}>
          <Text style={styles.label}>Destinataire</Text>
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
        <View style={styles.reviewSection}>
          <Text style={styles.label}>Montant envoyé</Text>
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
        <View style={styles.reviewTotal}>
          <Text style={styles.body}>Total débité</Text>
          <Text style={styles.reviewTotalValue}>
            {formatMinorAmount(quote.totalDebit, quote.currencyCode)}
          </Text>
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
        <SharedActionButton
          accessibilityHint="Confirme et exécute le transfert affiché"
          disabled={!restored || !quote.canProceed || !quote.recipient.verified}
          onPress={() => void confirm()}
          palette={draftButtonPalette}
        >
          Confirmer le transfert
        </SharedActionButton>
        <SharedActionButton
          accessibilityHint="Retourne à la saisie sans effectuer de transfert"
          palette={draftButtonPalette}
          onPress={() => {
            setQuote(null);
            setIdempotencyKey("");
            setError(null);
          }}
          variant="secondary"
        >
          Modifier
        </SharedActionButton>
      </ScrollView>
    );

  return (
    <ScrollView
      contentContainerStyle={styles.draft}
      indicatorStyle="white"
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.draftIntro}>
        <Text accessibilityRole="header" style={styles.title}>
          Envoyer à un compte Mansa
        </Text>
        <Text style={styles.body}>
          Le bénéficiaire, le solde et les frais seront vérifiés avant toute confirmation.
        </Text>
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Destinataire</Text>
        <TextInput
          accessibilityLabel="Identifiant du destinataire"
          editable={!quoting}
          autoCapitalize="none"
          autoCorrect={false}
          onChangeText={(value) => {
            invalidateDraftQuote();
            setRecipientHandle(value);
          }}
          placeholder="mansa_… ou utilisateur"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={recipientHandle}
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>
          Montant{walletCurrency === null ? "" : ` · ${walletCurrency}`}
        </Text>
        <TextInput
          accessibilityLabel={`Montant du transfert en ${walletCurrency ?? "devise du wallet"}`}
          editable={!quoting}
          keyboardType="decimal-pad"
          onChangeText={(value) => {
            invalidateDraftQuote();
            setAmount(value);
          }}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, styles.amountInput]}
          value={amount}
        />
      </View>
      <View style={styles.field}>
        <Text style={styles.label}>Motif · Facultatif</Text>
        <TextInput
          accessibilityLabel="Motif du transfert"
          editable={!quoting}
          maxLength={280}
          onChangeText={(value) => {
            invalidateDraftQuote();
            setMessage(value);
          }}
          placeholder="Motif"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={message}
        />
      </View>
      <SharedActionButton
        accessibilityHint="Vérifie le transfert sans débiter le wallet"
        disabled={!restored || quoting}
        onPress={() => void preview()}
        palette={draftButtonPalette}
      >
        {quoting ? "Vérification…" : "Prévisualiser"}
      </SharedActionButton>
      {error === null ? null : <ContentState message={error} state="error" />}
    </ScrollView>
  );
}

function ConfirmedTransferMark() {
  const reduced = useReducedMotion();
  const [scale] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (reduced) {
      scale.setValue(1);
      return;
    }
    scale.setValue(0.9);
    const animation = Animated.timing(scale, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    animation.start();
    return () => {
      animation.stop();
    };
  }, [reduced, scale]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.successMark, { transform: [{ scale }] }]}
    >
      <Text style={styles.markText}>✓</Text>
    </Animated.View>
  );
}

const f = visual.foundations;
const draftButtonPalette = {
  primary: f.primaryCta,
  primaryText: f.primaryCtaText,
  border: f.border,
  text: f.textPrimary,
};
const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  draft: {
    backgroundColor: f.canvas,
    flexGrow: 1,
    gap: spacing.md,
    padding: spacing.md,
    paddingBottom: spacing.xl,
  },
  draftIntro: { gap: spacing.xs, paddingVertical: spacing.xs },
  field: { gap: spacing.xs },
  reviewSection: {
    borderBottomColor: f.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.xs,
    paddingBottom: spacing.md,
  },
  reviewTotal: {
    alignItems: "baseline",
    columnGap: spacing.sm,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  reviewTotalValue: {
    color: f.textPrimary,
    fontSize: typography.heading,
    fontVariant: ["tabular-nums"],
    fontWeight: "800",
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  amount: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  warning: { color: colors.primary, fontSize: typography.body, lineHeight: 22 },
  verified: { color: colors.focus, fontSize: typography.caption, fontWeight: "800" },
  success: { color: colors.success, fontSize: typography.body },
  failure: { color: colors.danger, fontSize: typography.body },
  successMark: {
    alignItems: "center",
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.success,
    borderWidth: 1,
    borderRadius: radius.pill,
    height: 48,
    justifyContent: "center",
    width: 48,
  },
  markText: { color: colors.success, fontSize: 26, fontWeight: "700" },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    gap: spacing.sm,
    padding: spacing.lg,
  },
  input: {
    backgroundColor: f.surface,
    borderColor: f.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: f.textPrimary,
    minHeight: 48,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  amountInput: {
    color: f.textPrimary,
    fontSize: 28,
    fontVariant: ["tabular-nums"],
    fontWeight: "700",
    minHeight: 60,
  },
});
