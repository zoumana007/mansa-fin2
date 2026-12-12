import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import type { ClientRuntime } from "../api/client-session";
import { withDocumentRequestDeadline } from "../api/document-request-deadline";
import {
  cancelClientPaymentRequest,
  createClientPaymentRequestIdempotencyKey,
  declineClientPaymentRequest,
  getClientPaymentRequests,
  getPrivateClientPaymentRequest,
  quoteClientPaymentRequest,
  readSharedPaymentRequest,
  majorAmountToMinor,
} from "../api/transfers";
import type { ClientPaymentRequest } from "../api/transfers";
import type { ClientPaymentRequestQuote } from "../api/transfers";
import { formatMinorAmount, getWalletContext } from "../api/wallet";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { ActionButton as SharedActionButton } from "@mansa/mobile-ui/action-button";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { ClipboardFeedback, useClipboardFeedback } from "../components/ClipboardFeedback";
import { useRequestExpiryPolicy } from "../hooks/useRequestExpiryPolicy";
import { formatRequestDuration } from "../api/request-expiry-policy";
import { QrScanner } from "../components/QrScanner";
import { OperationReceiptPdfButton } from "../components/OperationReceiptPdfButton";
import { OperationReceiptPreviewButton } from "../components/OperationReceiptPreviewButton";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import {
  buildPaymentRequestIntent,
  type PaymentRequestIntent,
} from "../api/payment-request-intent";
import {
  closeRequestAcceptance,
  loadRequestAcceptance,
  submitRequestAcceptance,
} from "../services/payment-request-acceptance";
import {
  closeRequestCreation,
  loadRequestCreation,
  submitRequestCreation,
  verifyRequestCreation,
} from "../services/payment-request-creation";
import type { RequestCreation } from "../services/request-creation-journal";
import { parseRequestConfirmation } from "../api/payment-request-confirmation";
import {
  parsePaymentRequestLink,
  paymentRequestLink,
  type SharedRequestEntry,
} from "../api/payment-request-link";

const requestTheme = clientSpaceThemes.transfers;
const requestStatusLabels: Record<string, string> = {
  ACTIVE: "En attente",
  ACCEPTED: "Payée",
  DECLINED: "Refusée",
  CANCELLED: "Annulée",
  EXPIRED: "Expirée",
};

type Props = ClientRuntime & {
  initialRecipientHandle?: string | null;
  recipientRequestKey?: number;
  sharedRequest?: SharedRequestEntry | null;
  onConsumeSharedRequest?: (id: number) => void;
  expenseRequestReference?: string | null;
  notificationRequestReference?: string | null;
  onClearNotificationRequest?: () => void;
  onConsumeExpenseRequest?: () => void;
  onReturnToConversation?: () => void;
  returnLabel?: string;
};

export function PaymentRequestScreen(props: Props) {
  return (
    <PaymentRequestJourney
      key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])}
      {...props}
    />
  );
}

function PaymentRequestJourney({
  connectionState,
  session,
  initialRecipientHandle,
  recipientRequestKey,
  sharedRequest,
  onConsumeSharedRequest,
  expenseRequestReference,
  notificationRequestReference = null,
  onClearNotificationRequest,
  onConsumeExpenseRequest,
  onReturnToConversation,
  returnLabel = "Retour à la discussion",
}: Props) {
  const clipboard = useClipboardFeedback();
  const expiryPolicy = useRequestExpiryPolicy({ session, connectionState });
  const [recipientHandle, setRecipientHandle] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [sharedLink, setSharedLink] = useState("");
  const [scanningRequest, setScanningRequest] = useState(false);
  const openingLink = useRef(false);
  const consumedExpense = useRef<string | null>(null);
  const scrolledNotification = useRef<string | null>(null);
  const listOffset = useRef(0);
  const container = useRef<ScrollView>(null);
  const [wallet, setWallet] = useState<Awaited<ReturnType<typeof getWalletContext>> | null>(null);
  const [items, setItems] = useState<ClientPaymentRequest[]>([]);
  const [created, setCreated] = useState<ClientPaymentRequest | null>(null);
  const [paymentAmounts, setPaymentAmounts] = useState<Record<string, string>>({});
  const [paymentQuotes, setPaymentQuotes] = useState<Record<string, ClientPaymentRequestQuote>>({});
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [listState, setListState] = useState<"loading" | "ready" | "error">("loading");
  const revision = useRef(0);
  const decision = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PaymentRequestIntent | null>(null);
  const [journal, setJournal] = useState<"loading" | "ready" | "error">("loading");
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const [terminalReference, setTerminalReference] = useState<string | null>(null);
  const accepting = useRef(false);
  const creating = useRef(false);
  const [creationToRetry, setCreationToRetry] = useState<RequestCreation | null>(null);
  const [creationClosurePending, setCreationClosurePending] = useState(false);
  const [creationJournal, setCreationJournal] = useState<"loading" | "ready" | "error">("loading");
  const apiBaseUrl = session?.apiBaseUrl;
  const payerWalletId = session?.payerWalletId;

  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    void loadRequestCreation({ apiBaseUrl, payerWalletId })
      .then((command) => {
        if (!active) return;
        setCreationToRetry(command);
        setCreationJournal("ready");
      })
      .catch(() => {
        if (active) setCreationJournal("error");
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId]);

  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    void loadRequestAcceptance({ apiBaseUrl, payerWalletId })
      .then((intent) => {
        if (active) {
          setPending(intent);
          setJournal("ready");
        }
      })
      .catch(() => {
        if (active) setJournal("error");
      });
    return () => {
      active = false;
    };
  }, [apiBaseUrl, payerWalletId]);

  const reload = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const read = ++revision.current;
    setRefreshing(true);
    setPaymentQuotes({});
    const [context, requests] = await Promise.allSettled([
      withDocumentRequestDeadline((signal) =>
        getWalletContext(session, (input, init) => fetch(input, { ...init, signal })),
      ),
      notificationRequestReference === null
        ? getClientPaymentRequests(session)
        : getPrivateClientPaymentRequest(session, notificationRequestReference),
    ]);
    if (read !== revision.current) return;
    setWallet(context.status === "fulfilled" ? context.value : null);
    if (requests.status === "fulfilled" && Array.isArray(requests.value)) {
      setItems(requests.value);
      setCreated((previous) =>
        previous === null
          ? null
          : (requests.value.find((item) => item.publicReference === previous.publicReference) ??
            null),
      );
      setListState("ready");
    } else setListState("error");
    setRefreshing(false);
  }, [session, connectionState, notificationRequestReference]);

  useEffect(() => {
    void reload();
    return () => {
      revision.current++;
    };
  }, [reload]);

  useEffect(() => {
    if (notificationRequestReference === null) {
      scrolledNotification.current = null;
      return;
    }
    if (
      refreshing ||
      listState === "loading" ||
      scrolledNotification.current === notificationRequestReference
    )
      return;
    const frame = requestAnimationFrame(() => {
      scrolledNotification.current = notificationRequestReference;
      container.current?.scrollTo({ y: listOffset.current, animated: false });
    });
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [notificationRequestReference, refreshing, listState]);

  useEffect(() => {
    if (initialRecipientHandle !== undefined && initialRecipientHandle !== null) {
      setRecipientHandle(initialRecipientHandle.replace(/^@/, ""));
    }
  }, [initialRecipientHandle, recipientRequestKey]);

  useEffect(() => {
    if (sharedRequest == null || session === null || connectionState !== "online") return;
    setSharedLink(sharedRequest.reference);
    setScanningRequest(false);
    onConsumeSharedRequest?.(sharedRequest.id);
  }, [sharedRequest, onConsumeSharedRequest, connectionState, session]);

  const openSharedRequest = useCallback(
    async (value: string) => {
      if (session === null || connectionState !== "online" || openingLink.current) return false;
      const reference = parsePaymentRequestLink(value);
      if (reference === null) {
        setError("Collez un lien ou une référence de demande Mansa valide.");
        return false;
      }
      openingLink.current = true;
      setError(null);
      setLoading(true);
      try {
        const request = await readSharedPaymentRequest(session, reference);
        setItems((current) => [
          request,
          ...current.filter((item) => item.publicReference !== reference),
        ]);
        setPaymentQuotes((current) =>
          Object.fromEntries(
            Object.entries(current).filter(([, quote]) => quote.publicReference !== reference),
          ),
        );
        setSharedLink("");
        return true;
      } catch {
        setError(
          "Impossible d’ouvrir cette demande. Vérifiez le lien, le destinataire et la date d’expiration.",
        );
        return false;
      } finally {
        openingLink.current = false;
        setLoading(false);
      }
    },
    [session, connectionState],
  );

  useEffect(() => {
    if (expenseRequestReference == null) {
      consumedExpense.current = null;
      return;
    }
    if (
      session === null ||
      connectionState !== "online" ||
      refreshing ||
      listState === "loading" ||
      openingLink.current ||
      consumedExpense.current === expenseRequestReference
    )
      return;
    consumedExpense.current = expenseRequestReference;
    setSharedLink(expenseRequestReference);
    onConsumeExpenseRequest?.();
    void openSharedRequest(expenseRequestReference).then((opened) => {
      if (opened) container.current?.scrollTo({ y: listOffset.current, animated: false });
    });
  }, [
    expenseRequestReference,
    onConsumeExpenseRequest,
    session,
    connectionState,
    refreshing,
    listState,
    openSharedRequest,
  ]);

  if (session === null)
    return <ContentState message="Connectez-vous pour demander de l’argent." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState message="Une demande d’argent est créée et vérifiée en ligne." state="empty" />
    );

  const sendCreation = async (command: RequestCreation, verifyOnly = false) => {
    if (creating.current || creationJournal !== "ready") return;
    creating.current = true;
    setLoading(true);
    setError(null);
    try {
      if (creationClosurePending) {
        await closeRequestCreation(session, command);
        setCreationToRetry(null);
        setCreationClosurePending(false);
        return;
      }
      const settled = verifyOnly
        ? await verifyRequestCreation(session)
        : await submitRequestCreation(session, command);
      if (settled === null) {
        setError("Demande pas encore retrouvée. Aucun renvoi n’a été effectué.");
        return;
      }
      const { result, closed } = settled;
      setCreationToRetry(closed ? null : command);
      setCreationClosurePending(!closed);
      setCreated(result);
      setItems((current) => [
        result,
        ...current.filter((item) => item.publicReference !== result.publicReference),
      ]);
      setRecipientHandle("");
      setAmount("");
      setReason("");
      if (!closed) setError("Demande confirmée par Mansa. Il reste à clôturer son suivi local.");
    } catch (caught) {
      try {
        const original = await loadRequestCreation(session);
        setCreationToRetry(original);
        setError(
          creationClosurePending
            ? "Demande confirmée. Impossible de clôturer son suivi local."
            : original !== null
              ? "Création non confirmée. Réessayez la demande d’origine."
              : caught instanceof Error
                ? caught.message
                : "Création de la demande impossible.",
        );
      } catch {
        setCreationJournal("error");
      }
    } finally {
      creating.current = false;
      setLoading(false);
    }
  };

  const submit = async () => {
    const normalizedHandle = recipientHandle.trim().toLowerCase();
    if (normalizedHandle.length > 0 && !/^[a-z0-9_.-]{3,30}$/.test(normalizedHandle)) {
      setError(
        "Saisissez un identifiant Mansa valide ou laissez vide pour créer un lien personnel.",
      );
      return;
    }
    if (wallet === null) {
      setError("Le contexte du wallet est indisponible.");
      return;
    }
    const amountMinor =
      amount.trim().length === 0 ? undefined : majorAmountToMinor(amount, wallet.currencyCode);
    if (amount.trim().length > 0 && amountMinor === null) {
      setError(
        `Saisissez un montant ${wallet.currencyCode} valide, ou laissez vide pour un montant libre.`,
      );
      return;
    }
    await sendCreation({
      ...(normalizedHandle.length === 0 ? {} : { recipientHandle: normalizedHandle }),
      ...(typeof amountMinor === "string" ? { amount: amountMinor } : {}),
      currencyCode: wallet.currencyCode,
      countryCode: wallet.countryCode,
      environment: wallet.environment,
      idempotencyKey: createClientPaymentRequestIdempotencyKey(),
      ...(reason.trim().length === 0 ? {} : { reason: reason.trim() }),
    });
  };

  const accept = async (item: ClientPaymentRequest) => {
    if (
      wallet === null ||
      pending !== null ||
      journal !== "ready" ||
      refreshing ||
      listState !== "ready"
    )
      return;
    const enteredAmount = paymentAmounts[item.id] ?? "";
    const amountMinor =
      item.amount === null ? majorAmountToMinor(enteredAmount, wallet.currencyCode) : undefined;
    if (item.amount === null && amountMinor === null) {
      setError(`Saisissez le montant à payer en ${wallet.currencyCode}.`);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const quote = await quoteClientPaymentRequest(session, item.publicReference, {
        ...(typeof amountMinor === "string" ? { amount: amountMinor } : {}),
      });
      setPaymentQuotes((current) => ({ ...current, [item.id]: quote }));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Devis de la demande impossible.");
    } finally {
      setLoading(false);
    }
  };

  const executeAcceptance = async (intent: PaymentRequestIntent) => {
    if (journal !== "ready" || accepting.current) return;
    accepting.current = true;
    setLoading(true);
    setError(null);
    const terminalOnly = terminalReference === intent.reference;
    const closingOnly = confirmed === intent.reference || terminalOnly;
    try {
      if (closingOnly) {
        await closeRequestAcceptance(session, intent);
        setPending(null);
        return;
      }
      const { outcome, result, closed } = await submitRequestAcceptance(session, intent);
      setPending(closed ? null : intent);
      setPaymentQuotes((current) =>
        Object.fromEntries(
          Object.entries(current).filter(([, quote]) => quote.publicReference !== intent.reference),
        ),
      );
      if (outcome === "terminal") {
        setTerminalReference(result.publicReference);
        setItems((current) =>
          current.map((item) =>
            item.publicReference === result.publicReference
              ? { ...item, status: result.status }
              : item,
          ),
        );
        setError(
          result.status === "EXPIRED"
            ? "Cette demande a expiré. Aucun paiement n’a été effectué."
            : "Cette demande a été clôturée sans paiement.",
        );
        return;
      }
      setConfirmed(result.publicReference);
      setItems((current) =>
        current.map((item) => (item.id === result.id ? { ...item, ...result } : item)),
      );
      if (!closed) setError("Paiement confirmé par Mansa. Il reste à clôturer son suivi local.");
    } catch {
      setPending(intent);
      setError(
        terminalOnly
          ? "La demande est clôturée sans paiement. Le suivi local n’a pas pu être effacé."
          : closingOnly
            ? "Paiement confirmé. Le suivi local n’a pas pu être clôturé ; aucun paiement n’a été renvoyé."
            : "Paiement non confirmé. La reprise conserve le devis et la clé d’origine.",
      );
    } finally {
      accepting.current = false;
      setLoading(false);
    }
  };

  const confirmAcceptance = async (item: ClientPaymentRequest) => {
    if (
      wallet === null ||
      pending !== null ||
      journal !== "ready" ||
      accepting.current ||
      refreshing ||
      listState !== "ready"
    )
      return;
    const quote = paymentQuotes[item.id];
    if (quote === undefined) return;
    try {
      await executeAcceptance(
        buildPaymentRequestIntent(
          item,
          quote,
          session.payerWalletId,
          createClientPaymentRequestIdempotencyKey(),
        ),
      );
    } catch {
      setError("Le devis n’est pas valide. Rechargez-le avant de confirmer.");
    }
  };

  const decline = async (item: ClientPaymentRequest) => {
    if (
      decision.current ||
      refreshing ||
      listState !== "ready" ||
      pending?.reference === item.publicReference
    )
      return;
    decision.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await declineClientPaymentRequest(session, item.publicReference);
      applyDecision(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Refus de la demande impossible.");
    } finally {
      decision.current = false;
      setLoading(false);
    }
  };

  const cancel = async (item: ClientPaymentRequest) => {
    if (decision.current || refreshing || listState !== "ready") return;
    decision.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await cancelClientPaymentRequest(session, item.publicReference);
      applyDecision(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Annulation de la demande impossible.");
    } finally {
      decision.current = false;
      setLoading(false);
    }
  };

  const applyDecision = (result: ClientPaymentRequest) => {
    setItems((current) =>
      current.map((item) =>
        item.publicReference === result.publicReference ? { ...item, ...result } : item,
      ),
    );
    setCreated((current) =>
      current?.publicReference === result.publicReference ? result : current,
    );
    setPaymentQuotes((current) =>
      Object.fromEntries(
        Object.entries(current).filter(
          ([, quote]) => quote.publicReference !== result.publicReference,
        ),
      ),
    );
  };

  const createdLink = created === null ? null : paymentRequestLink(created.publicReference);

  if (scanningRequest)
    return (
      <QrScanner
        purpose="request"
        onCancel={() => {
          setScanningRequest(false);
        }}
        onScanned={(value) => {
          setScanningRequest(false);
          const reference = parsePaymentRequestLink(value);
          if (reference === null) {
            setError("Ce QR ne contient pas une demande Mansa valide.");
            return;
          }
          setError(null);
          setSharedLink(reference);
        }}
      />
    );

  const requestContent = (
    <ScrollView
      ref={container}
      contentContainerStyle={styles.container}
      indicatorStyle="white"
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>
          Demander de l’argent
        </Text>
        <Text style={styles.body}>
          Une demande ne peut jamais débiter automatiquement le compte du destinataire.
        </Text>
      </View>
      <Text style={styles.label}>Identifiant Mansa (facultatif)</Text>
      <TextInput
        accessibilityLabel="Identifiant de la personne sollicitée"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading && creationToRetry === null}
        onChangeText={setRecipientHandle}
        placeholder="mansa_… ou utilisateur"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={recipientHandle}
      />
      <Text style={styles.label}>
        Montant en {wallet?.currencyCode ?? "devise du wallet"} (facultatif)
      </Text>
      <TextInput
        accessibilityLabel="Montant demandé"
        keyboardType="decimal-pad"
        editable={!loading && creationToRetry === null}
        onChangeText={setAmount}
        placeholder="Montant libre"
        placeholderTextColor={colors.textMuted}
        style={[styles.input, styles.amountInput]}
        value={amount}
      />
      <Text style={styles.label}>Motif facultatif</Text>
      <TextInput
        accessibilityLabel="Motif de la demande"
        maxLength={280}
        editable={!loading && creationToRetry === null}
        onChangeText={setReason}
        placeholder="Ex. participation au repas"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={reason}
      />
      {creationToRetry === null ? (
        <Text style={styles.note}>
          {expiryPolicy === null
            ? "Mansa indiquera la date d’expiration après la création."
            : `Durée actuelle : ${formatRequestDuration(expiryPolicy.requestDays)}. La date d’expiration sera confirmée à la création.`}
        </Text>
      ) : null}
      <SharedActionButton
        accessibilityHint="Crée une demande qui nécessitera toujours l’accord du payeur"
        disabled={
          loading ||
          refreshing ||
          creationJournal !== "ready" ||
          (creationToRetry === null && wallet === null)
        }
        onPress={() => void (creationToRetry === null ? submit() : sendCreation(creationToRetry))}
        palette={requestButtonPalette}
      >
        {creationToRetry === null
          ? "Créer la demande"
          : creationClosurePending
            ? "Clôturer le suivi"
            : "Réessayer la même demande"}
      </SharedActionButton>
      {creationToRetry === null || creationClosurePending ? null : (
        <ActionButton
          accessibilityHint="Consulte Mansa sans renvoyer la demande"
          disabled={loading || refreshing || creationJournal !== "ready"}
          onPress={() => void sendCreation(creationToRetry, true)}
          variant="secondary"
        >
          Vérifier sans renvoyer
        </ActionButton>
      )}
      {creationJournal === "error" ? (
        <ContentState
          message="Impossible de lire le stockage sécurisé des demandes. Rouvrez cet écran avant de réessayer."
          state="error"
        />
      ) : null}
      {creationToRetry === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Demande enregistrée ·{" "}
          {creationToRetry.recipientHandle
            ? `@${creationToRetry.recipientHandle}`
            : "Lien personnel"}{" "}
          ·{" "}
          {creationToRetry.amount === undefined
            ? "Montant libre"
            : formatMinorAmount(creationToRetry.amount, creationToRetry.currencyCode)}
        </Text>
      )}
      {loading ? (
        <ContentState message="Vérification sécurisée par Mansa…" state="loading" />
      ) : null}
      {error === null ? null : <ContentState message={error} state="error" />}
      <View style={styles.received}>
        <Text accessibilityRole="header" style={styles.heading}>
          Ouvrir une demande reçue
        </Text>
        <TextInput
          accessibilityLabel="Lien ou référence de demande reçue"
          autoCapitalize="none"
          autoCorrect={false}
          editable={!loading && !refreshing}
          onChangeText={setSharedLink}
          placeholder="Coller un lien ou une référence"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={sharedLink}
        />
        <ActionButton
          accessibilityHint="Consulte la demande partagée sans effectuer de paiement"
          disabled={loading || refreshing || sharedLink.trim().length === 0}
          onPress={() => void openSharedRequest(sharedLink)}
          variant="secondary"
        >
          Ouvrir la demande
        </ActionButton>
        <ActionButton
          accessibilityHint="Lit un QR de demande sans autoriser de paiement"
          disabled={loading || refreshing}
          onPress={() => {
            setScanningRequest(true);
          }}
          variant="secondary"
        >
          Scanner une demande
        </ActionButton>
      </View>
      {journal === "error" ? (
        <ContentState
          message="Le stockage sécurisé est indisponible. Aucun paiement de demande ne peut être lancé."
          state="error"
        />
      ) : null}
      {confirmed === null ? null : (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Paiement confirmé · {confirmed}
        </Text>
      )}
      {pending === null ? null : (
        <GlassPanel accentColor={requestTheme.accent} style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            {confirmed === pending.reference || terminalReference === pending.reference
              ? "Suivi local à clôturer"
              : "Paiement à reprendre"}
          </Text>
          <Text style={styles.body}>
            Demande {pending.reference} ·{" "}
            {formatMinorAmount(pending.command.expectedTotalDebit, pending.currencyCode)}
          </Text>
          <ActionButton
            disabled={loading || refreshing}
            accessibilityHint={
              confirmed === pending.reference || terminalReference === pending.reference
                ? "Clôture le suivi local sans renvoyer le paiement"
                : "Relance uniquement le paiement déjà autorisé avec la même clé"
            }
            onPress={() => {
              void executeAcceptance(pending);
            }}
          >
            {confirmed === pending.reference || terminalReference === pending.reference
              ? "Clôturer le suivi local"
              : "Reprendre le paiement"}
          </ActionButton>
        </GlassPanel>
      )}
      {created !== null && created.status !== "ACTIVE" ? (
        <Text accessibilityLiveRegion="polite" style={styles.body}>
          Demande retrouvée · {created.publicReference}. Elle n’est plus active.
        </Text>
      ) : null}
      {created?.status !== "ACTIVE" || createdLink === null ? null : (
        <GlassPanel accentColor={requestTheme.accent} style={styles.card}>
          <Text style={styles.label}>DEMANDE CRÉÉE</Text>
          <Text style={styles.heading}>Partagez votre demande</Text>
          <Text style={styles.body}>
            {created.amount === null
              ? "Montant libre"
              : formatMinorAmount(created.amount, created.currencyCode)}
          </Text>
          <Text selectable style={styles.body}>
            Référence : {created.publicReference}
          </Text>
          <Text style={styles.body}>
            Expire le {new Date(created.expiresAt).toLocaleDateString("fr-FR")}
          </Text>
          <View accessibilityLabel="QR de la demande de paiement" style={styles.qrFrame}>
            <QRCode backgroundColor="#F7F9FC" color="#101828" size={176} value={createdLink} />
          </View>
          <Text style={styles.qrCaption}>
            Le QR et le lien portent uniquement la référence de cette demande Mansa.
          </Text>
          <View style={styles.copyRow}>
            <Text style={styles.copyLabel}>Lien de la demande</Text>
            <MotionPressable
              accessibilityRole="button"
              accessibilityLabel="Copier le lien de la demande"
              onPress={() => void clipboard.copy(createdLink)}
              style={styles.copyButton}
            >
              <View
                accessible={false}
                importantForAccessibility="no-hide-descendants"
                style={styles.copyGlyph}
              >
                <View style={styles.copyBack} />
                <View style={styles.copyFront} />
              </View>
            </MotionPressable>
          </View>
          <ActionButton
            accessibilityHint="Ouvre les options de partage du téléphone avec la référence Mansa"
            onPress={() => {
              void Share.share({
                message: createdLink,
                title: "Demande Mansa",
              });
            }}
            variant="secondary"
          >
            Partager la demande
          </ActionButton>
        </GlassPanel>
      )}
      <Text
        accessibilityRole="header"
        style={styles.heading}
        onLayout={({ nativeEvent }) => {
          listOffset.current = nativeEvent.layout.y;
        }}
      >
        {notificationRequestReference === null
          ? "Demandes reçues et envoyées"
          : "Demande liée à la notification"}
      </Text>
      {notificationRequestReference === null || onClearNotificationRequest === undefined ? null : (
        <ActionButton
          variant="secondary"
          accessibilityHint="Affiche à nouveau toutes les demandes"
          onPress={onClearNotificationRequest}
        >
          Toutes les demandes
        </ActionButton>
      )}
      {onReturnToConversation === undefined ? null : (
        <ActionButton
          accessibilityHint="Revient au fil d’origine et recharge les statuts depuis Mansa"
          disabled={loading}
          onPress={onReturnToConversation}
          variant="secondary"
        >
          {returnLabel}
        </ActionButton>
      )}
      <ActionButton
        accessibilityHint="Recharge vos demandes depuis Mansa et efface les anciens devis"
        disabled={loading || refreshing}
        onPress={() => void reload()}
        variant="secondary"
      >
        {refreshing ? "Actualisation…" : "Actualiser les demandes"}
      </ActionButton>
      {listState === "error" ? (
        <ContentState
          state="error"
          message="Impossible de vérifier les demandes. Actualisez pour réessayer."
        />
      ) : null}
      {!refreshing && wallet === null ? (
        <ContentState
          state="error"
          message="Le portefeuille n’a pas pu être vérifié. Actualisez pour créer ou payer une demande."
        />
      ) : null}
      {items.length === 0 && listState !== "ready" ? null : items.length === 0 ? (
        <ContentState message="Aucune demande reçue ou envoyée." state="empty" />
      ) : (
        items.map((item) => {
          const paymentQuote = paymentQuotes[item.id];
          const confirmation =
            item.status === "ACCEPTED"
              ? parseRequestConfirmation(item.confirmation, item.currencyCode)
              : null;
          const receipt = item.status === "ACCEPTED" ? item.receipt : null;
          const hasReceipt =
            receipt != null &&
            /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(receipt.id) &&
            /^trr_[a-f0-9]{32}$/.test(receipt.reference) &&
            /^trf_[a-f0-9]{32}$/.test(receipt.operationReference) &&
            /^[1-9]\d{0,38}$/.test(receipt.amount) &&
            receipt.currencyCode === item.currencyCode &&
            (confirmation === null || confirmation.amount === receipt.amount);
          return (
            <GlassPanel accentColor={requestTheme.accent} key={item.id} style={styles.card}>
              <Text style={styles.label}>
                {item.audience === "RECEIVED" ? "Demande reçue" : "Demande envoyée"}
              </Text>
              {item.audience !== "RECEIVED" ? null : (
                <Text style={styles.body}>
                  De : {item.requester?.firstName ?? item.requester?.mansaIdentifier ?? "Mansa"}
                </Text>
              )}
              <Text style={styles.body}>
                {confirmation !== null
                  ? formatMinorAmount(confirmation.amount, confirmation.currencyCode)
                  : item.amount === null
                    ? "Montant libre"
                    : formatMinorAmount(item.amount, item.currencyCode)}
              </Text>
              <Text style={styles.body}>{item.reason ?? "Sans motif"}</Text>
              <Text style={styles.status}>{requestStatusLabels[item.status] ?? item.status}</Text>
              <Text selectable style={styles.reference}>
                {item.publicReference}
              </Text>
              {confirmation === null ? null : (
                <View>
                  <Text accessibilityRole="header" style={styles.heading}>
                    Confirmation de paiement
                  </Text>
                  <Text style={styles.body}>
                    Total débité :{" "}
                    {formatMinorAmount(confirmation.totalDebit, confirmation.currencyCode)}
                  </Text>
                  <Text style={styles.body}>
                    Frais et taxes :{" "}
                    {formatMinorAmount(confirmation.feesAndTaxes, confirmation.currencyCode)}
                  </Text>
                  <Text style={styles.body}>
                    Payé le {new Date(confirmation.completedAt).toLocaleString("fr-FR")}
                  </Text>
                  <Text selectable style={styles.reference}>
                    Paiement : {confirmation.paymentReference}
                  </Text>
                </View>
              )}
              {hasReceipt ? (
                <>
                  <OperationReceiptPreviewButton
                    session={session}
                    identity={{ ...receipt, kind: "TRANSFER" }}
                  />
                  <OperationReceiptPdfButton
                    session={session}
                    kind="TRANSFER"
                    receiptId={receipt.id}
                  />
                </>
              ) : null}
              {item.audience !== "RECEIVED" || item.status !== "ACTIVE" ? null : (
                <>
                  {item.amount !== null ? null : (
                    <TextInput
                      accessibilityLabel={`Montant à payer pour ${item.publicReference}`}
                      editable={!loading && pending === null}
                      keyboardType="decimal-pad"
                      onChangeText={(value) => {
                        setPaymentAmounts((current) => ({ ...current, [item.id]: value }));
                        setPaymentQuotes((current) =>
                          Object.fromEntries(
                            Object.entries(current).filter(([id]) => id !== item.id),
                          ),
                        );
                      }}
                      placeholder={`Montant en ${item.currencyCode}`}
                      placeholderTextColor={colors.textMuted}
                      style={styles.input}
                      value={paymentAmounts[item.id] ?? ""}
                    />
                  )}
                  <ActionButton
                    accessibilityHint="Confirme le paiement volontaire de cette demande"
                    disabled={
                      loading ||
                      refreshing ||
                      listState !== "ready" ||
                      wallet === null ||
                      pending !== null ||
                      journal !== "ready"
                    }
                    onPress={() => void accept(item)}
                  >
                    Voir le devis
                  </ActionButton>
                  {paymentQuote === undefined ? null : (
                    <GlassPanel accentColor={requestTheme.accent} style={styles.card}>
                      <Text style={styles.body}>
                        Montant : {formatMinorAmount(paymentQuote.amount, item.currencyCode)}
                      </Text>
                      <Text style={styles.body}>
                        Frais : {formatMinorAmount(paymentQuote.feeAmount, item.currencyCode)}
                      </Text>
                      {paymentQuote.taxAmount !== "0" ? (
                        <Text style={styles.body}>
                          Taxes : {formatMinorAmount(paymentQuote.taxAmount, item.currencyCode)}
                        </Text>
                      ) : null}
                      <Text style={styles.body}>
                        Total débité :{" "}
                        {formatMinorAmount(paymentQuote.totalDebit, item.currencyCode)}
                      </Text>
                      <ActionButton
                        accessibilityHint="Confirme le montant total et autorise le paiement"
                        disabled={
                          loading ||
                          refreshing ||
                          listState !== "ready" ||
                          wallet === null ||
                          pending !== null ||
                          journal !== "ready"
                        }
                        onPress={() => void confirmAcceptance(item)}
                      >
                        Confirmer et payer
                      </ActionButton>
                    </GlassPanel>
                  )}
                  {item.canDecline === false ? null : (
                    <ActionButton
                      accessibilityHint="Refuse cette demande sans débiter votre wallet"
                      disabled={
                        loading ||
                        refreshing ||
                        listState !== "ready" ||
                        pending?.reference === item.publicReference
                      }
                      onPress={() => void decline(item)}
                      variant="secondary"
                    >
                      Refuser
                    </ActionButton>
                  )}
                </>
              )}
              {item.audience !== "SENT" || item.status !== "ACTIVE" ? null : (
                <ActionButton
                  accessibilityHint="Annule cette demande sans modifier le solde du wallet"
                  disabled={loading || refreshing || listState !== "ready"}
                  onPress={() => void cancel(item)}
                  variant="secondary"
                >
                  Annuler la demande
                </ActionButton>
              )}
            </GlassPanel>
          );
        })
      )}
    </ScrollView>
  );
  return (
    <View style={styles.requestSurface}>
      {requestContent}
      {clipboard.notice === null ? null : (
        <ClipboardFeedback key={clipboard.notice.version} status={clipboard.notice.status} />
      )}
    </View>
  );
}

const f = visual.foundations;
const requestButtonPalette = {
  primary: f.primaryCta,
  primaryText: f.primaryCtaText,
  border: f.border,
  text: f.textPrimary,
};
const styles = StyleSheet.create({
  requestSurface: { flex: 1 },
  container: { backgroundColor: f.canvas, flexGrow: 1, gap: spacing.sm, padding: spacing.md },
  intro: { gap: spacing.xs, paddingBottom: spacing.sm },
  copyRow: { alignItems: "center", flexDirection: "row", gap: spacing.sm },
  copyLabel: { color: f.textPrimary, flex: 1, fontSize: typography.body },
  copyButton: {
    alignItems: "center",
    backgroundColor: f.raisedSurface,
    borderColor: f.border,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  copyGlyph: { height: 19, width: 19 },
  copyBack: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 13,
    height: 14,
    borderRadius: 3,
    borderColor: f.textSecondary,
    borderWidth: 1.5,
  },
  copyFront: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: 13,
    height: 14,
    backgroundColor: f.raisedSurface,
    borderRadius: 3,
    borderColor: f.textPrimary,
    borderWidth: 1.5,
  },
  received: {
    borderTopColor: f.border,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingTop: spacing.md,
  },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  label: { color: colors.textMuted, fontSize: typography.caption },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  note: { color: f.textSecondary, fontSize: typography.caption, lineHeight: 20 },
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
  amountInput: { fontSize: 24, fontVariant: ["tabular-nums"], fontWeight: "700" },
  card: {
    gap: spacing.sm,
  },
  status: { color: colors.focus, fontSize: typography.caption, fontWeight: "800" },
  reference: { color: colors.textMuted, fontSize: typography.caption },
  qrFrame: {
    alignSelf: "center",
    backgroundColor: "#F7F9FC",
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  qrCaption: {
    color: colors.textMuted,
    fontSize: typography.caption,
    lineHeight: 18,
    textAlign: "center",
  },
});
