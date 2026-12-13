import { useEffect, useRef, useState } from "react";
import { Share, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import QRCode from "react-native-qrcode-svg";
import type { ClientRuntime } from "../api/client-session";
import { formatMinorAmount } from "../api/wallet";
import {
  canUseQrPayment,
  createQrPaymentIdempotencyKey,
  isMerchantQrCurrent,
  normalizeMerchantQrPayload,
  resolveMerchantQr,
} from "../api/qr-payment";
import type { CompletedQrPayment, ResolvedMerchantQr } from "../api/qr-payment";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import { MansaIcon } from "../components/MansaIcon";
import { ClipboardFeedback, useClipboardFeedback } from "../components/ClipboardFeedback";
import { parsePersonalTransferLink } from "../api/personal-transfer-link";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { QrScanner } from "../components/QrScanner";
import { getClientProfileOverview, type ClientProfile } from "../api/profile";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { canonicalMansaClientVisualDirection as visual } from "../theme/canonical-visual-direction";
import type { PendingQrPayment } from "../api/pending-qr-record";
import { closePendingQr, loadPendingQr, submitPendingQr } from "../services/pending-qr-payment";
import { OperationReceiptPdfButton } from "../components/OperationReceiptPdfButton";
import { OperationReceiptPreviewButton } from "../components/OperationReceiptPreviewButton";

const qrTheme = clientSpaceThemes.transfers;

type QrProps = ClientRuntime & { onClose?: () => void; onRecipient?: (handle: string) => void; allowPay?: boolean };

export function QrPaymentScreen({ onClose, allowPay = true, ...props }: QrProps) {
  const [tab, setTab] = useState<"Payer" | "Recevoir">("Payer");
  const Frame = onClose ? SafeAreaView : View;
  return (
    <Frame style={styles.qrScreen}>
      <View style={styles.qrHeader}>
        {onClose ? <MotionPressable accessibilityRole="button" accessibilityLabel="Fermer le QR" onPress={onClose} style={styles.circleButton}><MansaIcon name="close" color={colors.text} size={24} /></MotionPressable> : <View style={styles.headerSpacer} />}
        <View accessibilityRole="tablist" style={styles.qrSegments}>
          {(["Payer", "Recevoir"] as const).map(item => <MotionPressable key={item} accessibilityRole="tab" accessibilityState={{ selected: tab === item }} onPress={() => setTab(item)} style={[styles.qrSegment, tab === item && styles.qrSegmentSelected]}><Text style={styles.segmentText}>{item}</Text></MotionPressable>)}
        </View>
        <View style={styles.headerSpacer} />
      </View>
      {allowPay ? <View style={tab === "Payer" ? styles.qrBody : styles.hidden}>
        <QrPaymentJourney key={JSON.stringify([props.session?.apiBaseUrl, props.session?.payerWalletId])} {...props} scannerVisible={tab === "Payer"} startScanning={onClose !== undefined} />
      </View> : tab === "Payer" ? <ContentState state="empty" message="Le paiement QR n’est pas disponible pour ce compte." /> : null}
      {tab === "Recevoir" ? <ReceiveQr {...props} /> : null}
    </Frame>
  );
}

function ReceiveQr({ connectionState, session }: ClientRuntime) {
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [shareError, setShareError] = useState(false);
  const clipboard = useClipboardFeedback();
  useEffect(() => {
    let active = true;
    setProfile(null);
    setLoaded(false);
    if (session !== null && connectionState === "online") void getClientProfileOverview(session).then(
      overview => { if (active) { setProfile(overview.profile); setLoaded(true); } },
      () => { if (active) setLoaded(true); },
    );
    return () => { active = false; };
  }, [session, connectionState]);
  const handle = profile?.username;
  if (!handle) return <ContentState message={session !== null && connectionState === "online" && !loaded ? "Chargement de votre QR Mansa…" : "Votre QR nécessite un profil Mansa connecté."} state={session !== null && connectionState === "online" && !loaded ? "loading" : "empty"} />;
  const link = `mansa://transfer/${handle}`;
  return <ScrollView contentContainerStyle={styles.receiveContent}>
    <View style={styles.personalQrCard}>
      <View accessibilityLabel="QR personnel Mansa" style={styles.qrFrame}>
        <QRCode backgroundColor="#F7F9FC" color="#101828" size={182} value={link} />
      </View>
      <MotionPressable accessibilityRole="button" accessibilityLabel="Copier mon identifiant Mansa" onPress={() => void clipboard.copy(`@${handle}`)} style={styles.handleRow}>
        <Text style={styles.personalHandle}>@{handle}</Text><MansaIcon name="cards" color={colors.text} size={17} />
      </MotionPressable>
      <Text style={styles.receiveNote}>Partagez votre QR pour qu’un utilisateur Mansa vous retrouve et puisse vous envoyer de l’argent.</Text>
      <MotionPressable accessibilityRole="button" onPress={() => { setShareError(false); void Share.share({ message: link }).catch(() => setShareError(true)); }} style={styles.sharePill}>
        <MansaIcon name="share" color="#101828" size={19} /><Text style={styles.shareLabel}>Partager le lien</Text>
      </MotionPressable>
      {shareError ? <Text style={styles.body}>Le partage n’a pas pu être ouvert.</Text> : null}
    </View>
    {clipboard.notice ? <ClipboardFeedback key={clipboard.notice.version} status={clipboard.notice.status} /> : null}
  </ScrollView>;
}

function QrPaymentJourney({ connectionState, session, onRecipient, scannerVisible, startScanning }: ClientRuntime & { onRecipient?: ((handle: string) => void) | undefined; scannerVisible: boolean; startScanning: boolean }) {
  const [qrPayload, setQrPayload] = useState("");
  const [resolved, setResolved] = useState<ResolvedMerchantQr | null>(null);
  const [completed, setCompleted] = useState<CompletedQrPayment | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [checkedUnknown, setCheckedUnknown] = useState(false);
  const [notExecuted, setNotExecuted] = useState(false);
  const [pending, setPending] = useState<PendingQrPayment | null>(null);
  const [closure, setClosure] = useState<PendingQrPayment | null>(null);
  const [journal, setJournal] = useState<"loading" | "ready" | "error">("loading");
  const inFlight = useRef(false);
  const [scanning, setScanning] = useState(startScanning);
  const [error, setError] = useState<string | null>(null);
  const apiBaseUrl = session?.apiBaseUrl;
  const payerWalletId = session?.payerWalletId;

  useEffect(() => {
    if (apiBaseUrl === undefined || payerWalletId === undefined) return;
    let active = true;
    void loadPendingQr({ apiBaseUrl, payerWalletId })
      .then((intent) => {
        if (active) {
          setPending(intent);
          setUncertain(intent !== null);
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

  if (session === null)
    return <ContentState message="Connectez-vous pour effectuer un paiement QR." state="empty" />;

  const reset = () => {
    setQrPayload("");
    setResolved(null);
    setCompleted(null);
    setIdempotencyKey("");
    setError(null);
    setScanning(false);
    setUncertain(false);
    setPending(null);
    setNotExecuted(false);
    setCheckedUnknown(false);
  };

  const resolve = async (candidate = qrPayload) => {
    if (inFlight.current || uncertain || journal !== "ready") return;
    if (!canUseQrPayment(connectionState, true)) {
      setError("Un paiement QR doit être validé en ligne par Mansa.");
      return;
    }
    const personalHandle = parsePersonalTransferLink(candidate);
    if (personalHandle && onRecipient) {
      onRecipient(personalHandle);
      return;
    }
    const normalized = normalizeMerchantQrPayload(candidate);
    setResolved(null);
    setIdempotencyKey("");
    if (normalized === null) {
      setError("Ce code n’est pas un QR de paiement commerçant Mansa valide.");
      return;
    }
    inFlight.current = true;
    setLoading(true);
    setError(null);
    setNotExecuted(false);
    setQrPayload(normalized);
    try {
      const result = await resolveMerchantQr(session.apiBaseUrl, session.accessToken, normalized);
      if (!isMerchantQrCurrent(result.expiresAt))
        throw new Error("Ce QR a expiré. Scannez un nouveau code.");
      setResolved(result);
      setIdempotencyKey(createQrPaymentIdempotencyKey());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "QR impossible à valider.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const confirm = async (verifyOnly = false) => {
    if (inFlight.current || closure !== null) return;
    if (
      !canUseQrPayment(connectionState, true) ||
      journal !== "ready" ||
      (pending === null && (resolved === null || idempotencyKey.length === 0))
    ) {
      setError("La confirmation du paiement exige une connexion active.");
      return;
    }
    if (pending === null && resolved !== null && !isMerchantQrCurrent(resolved.expiresAt)) {
      reset();
      setError("Ce QR a expiré. Scannez un nouveau code.");
      return;
    }
    const intent =
      pending ??
      (resolved === null
        ? null
        : {
            command: {
              payerWalletId: session.payerWalletId,
              qrPayload,
              idempotencyKey,
              description: `Paiement QR ${resolved.transactionReference}`,
            },
            amount: resolved.amount,
            currencyCode: resolved.currencyCode,
          });
    if (intent === null) return;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const result = await submitPendingQr(session, intent, verifyOnly);
      if (result.state === "NOT_EXECUTED") {
        reset();
        setNotExecuted(true);
        setClosure(result.closed ? null : intent);
      } else if (result.state === "UNKNOWN") {
        setPending(intent);
        setCheckedUnknown(true);
      } else {
        setCompleted(result.payment);
        setPending(null);
        setUncertain(false);
        setClosure(result.closed ? null : intent);
      }
    } catch {
      setPending(intent);
      setUncertain(true);
      setError("Le résultat n’a pas pu être vérifié. La demande d’origine est conservée.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const finishLocalTracking = async () => {
    if (closure === null || inFlight.current) return;
    inFlight.current = true;
    setError(null);
    setLoading(true);
    try {
      await closePendingQr(session, closure);
      setClosure(null);
    } catch {
      setError("Impossible de clôturer le suivi local. Aucun paiement n’a été renvoyé.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };
  const localTracking =
    closure === null ? null : (
      <>
        <ContentState
          state="error"
          message={
            error ?? "Résultat confirmé par Mansa. Il reste à clôturer le suivi sur ce téléphone."
          }
        />
        <ActionButton
          accessibilityHint="Efface uniquement le suivi local, sans appeler le serveur"
          onPress={() => void finishLocalTracking()}
        >
          Clôturer le suivi local
        </ActionButton>
      </>
    );

  if (loading) return <ContentState message="Validation sécurisée par Mansa…" state="loading" />;
  if (journal === "loading")
    return <ContentState message="Recherche d’un paiement QR en attente…" state="loading" />;
  if (journal === "error")
    return (
      <ContentState
        message="Le stockage sécurisé des paiements QR est indisponible. Consultez l’historique avant de réessayer."
        state="error"
      />
    );
  if (pending !== null && completed === null)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Paiement QR à vérifier
        </Text>
        <Text style={styles.amount}>{formatMinorAmount(pending.amount, pending.currencyCode)}</Text>
        <Text style={styles.body}>
          Le résultat reste inconnu. Vérifiez la demande d’origine ou consultez l’historique avant
          tout autre paiement.
        </Text>
        {error === null ? null : <ContentState message={error} state="error" />}
        <ActionButton
          accessibilityHint="Demande le résultat au serveur sans déclencher de paiement"
          disabled={connectionState !== "online"}
          onPress={() => void confirm(true)}
        >
          Vérifier le paiement
        </ActionButton>
        {checkedUnknown ? (
          <ActionButton
            variant="secondary"
            accessibilityHint="Renvoie uniquement le paiement déjà autorisé avec la même clé"
            disabled={connectionState !== "online"}
            onPress={() => void confirm()}
          >
            Relancer la demande d’origine
          </ActionButton>
        ) : null}
      </ScrollView>
    );
  if (scanning && scannerVisible)
    return (
      <QrScanner
        onCancel={() => {
          setScanning(false);
        }}
        onScanned={(payload) => {
          setScanning(false);
          void resolve(payload);
        }}
      />
    );
  if (completed !== null)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Paiement confirmé
        </Text>
        <GlassPanel accentColor={qrTheme.accent} style={styles.card}>
          <Text style={styles.amount}>
            {formatMinorAmount(completed.amount, completed.currencyCode)}
          </Text>
          <Text accessibilityLiveRegion="polite" style={styles.success}>
            Paiement comptabilisé
          </Text>
          <Text selectable style={styles.body}>
            Référence : {completed.publicReference}
          </Text>
          <Text selectable style={styles.body}>
            Reçu : {completed.receiptReference}
          </Text>
        </GlassPanel>
        {completed.receiptId === undefined ? null : (
          <>
            <OperationReceiptPreviewButton
              key={`view-${completed.receiptId}`}
              session={session}
              identity={{
                kind: "PAYMENT",
                id: completed.receiptId,
                reference: completed.receiptReference,
                operationReference: completed.publicReference,
                amount: completed.amount,
                currencyCode: completed.currencyCode,
              }}
            />
            <OperationReceiptPdfButton
              session={session}
              kind="PAYMENT"
              receiptId={completed.receiptId}
            />
          </>
        )}
        {localTracking}
        <ActionButton
          disabled={closure !== null}
          accessibilityHint="Prépare un nouveau paiement QR"
          onPress={reset}
        >
          Nouveau paiement
        </ActionButton>
      </ScrollView>
    );

  if (notExecuted && closure !== null)
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          Aucun paiement exécuté
        </Text>
        {localTracking}
      </ScrollView>
    );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {notExecuted ? (
        <ContentState
          message="Mansa a confirmé qu’aucun paiement n’a été exécuté avec ce QR. Vous pouvez scanner un nouveau code."
          state="empty"
        />
      ) : null}
      <View style={styles.intro}>
        <Text accessibilityRole="header" style={styles.title}>
          Payer par QR
        </Text>
        {resolved === null ? (
          <Text style={styles.body}>
            Scannez le QR présenté par le commerçant. Mansa vérifiera sa signature et son expiration
            avant toute confirmation.
          </Text>
        ) : null}
      </View>
      {resolved === null ? (
        <>
          <ActionButton
            accessibilityHint="Ouvre la caméra pour scanner un QR commerçant"
            disabled={connectionState !== "online"}
            onPress={() => {
              setError(null);
              setScanning(true);
            }}
          >
            Scanner un QR
          </ActionButton>
          <Text style={styles.label}>Saisie de secours</Text>
          <TextInput
            accessibilityLabel="Contenu du QR commerçant"
            autoCapitalize="none"
            multiline
            onChangeText={setQrPayload}
            placeholder="mqr_…"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={qrPayload}
          />
          <ActionButton
            accessibilityHint="Vérifie le QR auprès de Mansa"
            onPress={() => void resolve(qrPayload)}
          >
            Vérifier le QR
          </ActionButton>
        </>
      ) : (
        <>
          <GlassPanel accentColor={qrTheme.accent} style={styles.card}>
            <Text style={styles.label}>Commerçant vérifié</Text>
            <Text style={styles.heading}>{resolved.merchant.tradeName}</Text>
            <Text style={styles.amount}>
              {formatMinorAmount(resolved.amount, resolved.currencyCode)}
            </Text>
            <Text style={styles.body}>Référence : {resolved.transactionReference}</Text>
            <Text style={styles.body}>
              Expire : {new Date(resolved.expiresAt).toLocaleString()}
            </Text>
          </GlassPanel>
          {uncertain ? (
            <ContentState
              state="error"
              message="Résultat non confirmé. Réessayez avec la même demande ou consultez l’historique des paiements avant de recommencer."
            />
          ) : (
            <Text style={styles.warning}>
              Confirmez uniquement si le commerçant et le montant correspondent à votre achat.
            </Text>
          )}
          <ActionButton
            accessibilityHint={
              uncertain
                ? "Vérifie la demande avec sa clé d’origine"
                : "Confirme et débite le wallet sélectionné"
            }
            disabled={connectionState !== "online"}
            onPress={() => void confirm()}
          >
            {uncertain ? "Vérifier le paiement" : "Confirmer le paiement"}
          </ActionButton>
          {uncertain ? null : (
            <ActionButton
              accessibilityHint="Abandonne ce paiement"
              onPress={reset}
              variant="secondary"
            >
              Annuler
            </ActionButton>
          )}
        </>
      )}
      {error === null ? null : <ContentState message={error} state="error" />}
    </ScrollView>
  );
}

const f = visual.foundations;
const styles = StyleSheet.create({
  qrScreen: { flex: 1, backgroundColor: f.canvas },
  qrBody: { flex: 1 },
  hidden: { display: "none" },
  qrHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
  circleButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: f.raisedSurface },
  headerSpacer: { width: 44 },
  qrSegments: { flexDirection: "row", backgroundColor: f.surface, padding: 3, borderRadius: 26 },
  qrSegment: { paddingHorizontal: spacing.md, minHeight: 40, alignItems: "center", justifyContent: "center", borderRadius: 22 },
  qrSegmentSelected: { backgroundColor: f.raisedSurface },
  segmentText: { color: f.textPrimary, fontSize: typography.body, fontWeight: "700" },
  receiveContent: { flexGrow: 1, padding: spacing.lg, justifyContent: "center" },
  receiveNote: { color: f.textSecondary, textAlign: "center", lineHeight: 22 },
  handleRow: { minHeight: 44, flexDirection: "row", gap: spacing.xs, alignItems: "center" },
  sharePill: { minHeight: 46, paddingHorizontal: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.sm, borderRadius: 24, backgroundColor: "#F7F9FC" },
  shareLabel: { color: "#101828", fontSize: typography.body, fontWeight: "700" },
  container: { backgroundColor: f.canvas, flexGrow: 1, gap: spacing.md, padding: spacing.md },
  intro: { gap: spacing.xs, paddingVertical: spacing.xs },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "700" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 24 },
  label: { color: colors.textMuted, fontSize: typography.caption },
  amount: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  warning: { color: qrTheme.accent, fontSize: typography.body, lineHeight: 24 },
  success: { color: colors.success, fontSize: typography.body, fontWeight: "700" },
  card: {
    gap: spacing.sm,
  },
  personalQrCard: { alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.xl, borderRadius: 26, borderWidth: StyleSheet.hairlineWidth, borderColor: f.border, backgroundColor: f.surface },
  qrFrame: { backgroundColor: "#F7F9FC", borderRadius: radius.lg, padding: spacing.md },
  personalHandle: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  input: {
    backgroundColor: f.surface,
    borderColor: f.border,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 80,
    padding: spacing.md,
    textAlignVertical: "top",
  },
});
