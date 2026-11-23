import { useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import type { ClientRuntime } from "../api/client-session";
import { formatMinorAmount } from "../api/wallet";
import {
  canUseQrPayment,
  createQrPaymentIdempotencyKey,
  normalizeMerchantQrPayload,
  payMerchantQr,
  resolveMerchantQr,
} from "../api/qr-payment";
import type { CompletedQrPayment, ResolvedMerchantQr } from "../api/qr-payment";
import { GlassPanel } from "@mansa/mobile-ui";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { QrScanner } from "../components/QrScanner";
import { getClientProfileOverview, type ClientProfile } from "../api/profile";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const qrTheme = clientSpaceThemes.transfers;

export function QrPaymentScreen({ connectionState, session }: ClientRuntime) {
  const [qrPayload, setQrPayload] = useState("");
  const [resolved, setResolved] = useState<ResolvedMerchantQr | null>(null);
  const [completed, setCompleted] = useState<CompletedQrPayment | null>(null);
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [loading, setLoading] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const inFlight = useRef(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [showPersonalQr, setShowPersonalQr] = useState(false);

  useEffect(() => {
    if (session === null || connectionState !== "online") return;
    let active = true;
    void getClientProfileOverview(session)
      .then((overview) => {
        if (active) setProfile(overview.profile);
      })
      .catch(() => {
        if (active) setProfile(null);
      });
    return () => {
      active = false;
    };
  }, [connectionState, session]);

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
  };

  const resolve = async (candidate = qrPayload) => {
    if (inFlight.current || uncertain) return;
    if (!canUseQrPayment(connectionState, true)) {
      setError("Un paiement QR doit être validé en ligne par Mansa.");
      return;
    }
    const normalized = normalizeMerchantQrPayload(candidate);
    if (normalized === null) {
      setError("Ce code n’est pas un QR de paiement commerçant Mansa valide.");
      return;
    }
    inFlight.current = true;
    setLoading(true);
    setError(null);
    setQrPayload(normalized);
    try {
      const result = await resolveMerchantQr(session.apiBaseUrl, session.accessToken, normalized);
      setResolved(result);
      setIdempotencyKey(createQrPaymentIdempotencyKey());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "QR impossible à valider.");
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  const confirm = async () => {
    if (inFlight.current) return;
    if (
      !canUseQrPayment(connectionState, true) ||
      resolved === null ||
      idempotencyKey.length === 0
    ) {
      setError("La confirmation du paiement exige une connexion active.");
      return;
    }
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const payment = await payMerchantQr(session.apiBaseUrl, session.accessToken, {
        payerWalletId: session.payerWalletId,
        qrPayload,
        idempotencyKey,
        description: `Paiement QR ${resolved.transactionReference}`,
      });
      if (payment.amount !== resolved.amount || payment.currencyCode !== resolved.currencyCode)
        throw new Error("Montant ou devise inattendus.");
      setCompleted(payment);
      setUncertain(false);
    } catch {
      setUncertain(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  if (loading) return <ContentState message="Validation sécurisée par Mansa…" state="loading" />;
  if (scanning)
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
      <View style={styles.container}>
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
        <ActionButton accessibilityHint="Prépare un nouveau paiement QR" onPress={reset}>
          Nouveau paiement
        </ActionButton>
      </View>
    );

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <GlassPanel accentColor={qrTheme.accent}>
        <Text accessibilityRole="header" style={styles.title}>
          Payer par QR
        </Text>
        {resolved === null ? (
          <Text style={styles.body}>
            Scannez le QR présenté par le commerçant. Mansa vérifiera sa signature et son expiration
            avant toute confirmation.
          </Text>
        ) : null}
      </GlassPanel>
      {resolved === null ? (
        <>
          <View style={styles.qrActions}>
            <ActionButton
              accessibilityHint="Affiche votre QR Mansa personnel"
              onPress={() => {
                setShowPersonalQr((current) => !current);
              }}
              variant="secondary"
            >
              {showPersonalQr ? "Masquer mon QR" : "Afficher mon QR"}
            </ActionButton>
          </View>
          {!showPersonalQr ? null : profile === null ? (
            <ContentState
              message="Votre QR personnel sera disponible dès que votre profil Mansa aura été chargé."
              state="loading"
            />
          ) : (
            <GlassPanel accentColor={qrTheme.accent} style={styles.personalQrCard}>
              <Text style={styles.label}>MON QR MANSA</Text>
              <View accessibilityLabel="QR personnel Mansa" style={styles.qrFrame}>
                <QRCode
                  backgroundColor="#F7F9FC"
                  color="#101828"
                  size={188}
                  value={`mansa://transfer/${profile.username}`}
                />
              </View>
              <Text style={styles.heading}>
                {profile.firstName} {profile.lastName}
              </Text>
              <Text selectable style={styles.personalHandle}>
                @{profile.username}
              </Text>
              <Text style={styles.body}>
                Ce QR partage uniquement votre identifiant Mansa public. Il ne contient ni solde, ni
                jeton, ni donnée bancaire.
              </Text>
            </GlassPanel>
          )}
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

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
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
  qrActions: { alignItems: "flex-start" },
  personalQrCard: { alignItems: "center", gap: spacing.sm, paddingVertical: spacing.lg },
  qrFrame: { backgroundColor: "#F7F9FC", borderRadius: radius.lg, padding: spacing.md },
  personalHandle: { color: qrTheme.accent, fontSize: typography.body, fontWeight: "800" },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: qrTheme.accent,
    borderRadius: radius.md,
    borderWidth: 1,
    color: colors.text,
    minHeight: 120,
    padding: spacing.md,
    textAlignVertical: "top",
  },
});
