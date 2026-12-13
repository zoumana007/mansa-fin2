import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import QRCode from "react-native-qrcode-svg";
import type { ClientRuntime } from "../api/client-session";
import {
  authorizeClientCashWithdrawal,
  cancelClientCashWithdrawalAuthorization,
  cashAmountToMinor,
  getClientCashReceipt,
  getClientCashWithdrawalAuthorization,
  listClientCashAgents,
  listClientCashReceipts,
  listClientCashTransactions,
  listClientCashWithdrawalAuthorizations,
  openClientCashDispute,
  quoteClientCashFee,
  type ClientCashAgentDirectory,
  type ClientCashFeeQuote,
  type ClientCashReceipt,
  type ClientCashTransaction,
  type ClientCashWithdrawalAuthorization,
} from "../api/cash-network";
import { formatMinorAmount, getWalletContext, type ClientWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";
import { buildCashReceiptShareMessage } from "../utils/cash-receipt";

const agentTypeLabels: Record<string, string> = {
  STANDARD: "Agent Mansa",
  PREMIUM: "Agent Premium",
  PARTNER_BRANCH: "Agence partenaire",
  MANSA_BRANCH: "Agence Mansa",
};
const cashTheme = clientSpaceThemes.services;

export function CashNetworkScreen({
  connectionState,
  initialMode = "WITHDRAWAL",
  onBack,
  onOpenActivity,
  onOpenSupport,
  session,
}: ClientRuntime & {
  initialMode?: "DEPOSIT" | "WITHDRAWAL";
  onBack: () => void;
  onOpenActivity: () => void;
  onOpenSupport: () => void;
}) {
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [directory, setDirectory] = useState<ClientCashAgentDirectory | null>(null);
  const [mode, setMode] = useState<"DEPOSIT" | "WITHDRAWAL">(initialMode);
  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState<ClientCashFeeQuote | null>(null);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [authorization, setAuthorization] = useState<ClientCashWithdrawalAuthorization | null>(
    null,
  );
  const [authorizations, setAuthorizations] = useState<ClientCashWithdrawalAuthorization[]>([]);
  const [transactions, setTransactions] = useState<ClientCashTransaction[]>([]);
  const [receipts, setReceipts] = useState<ClientCashReceipt[]>([]);
  const [selectedReceipt, setSelectedReceipt] = useState<ClientCashReceipt | null>(null);
  const [disputeTransactionId, setDisputeTransactionId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadSequence = useRef(0);
  const quoteSequence = useRef(0);

  const invalidateQuote = () => {
    quoteSequence.current += 1;
    setQuote(null);
    setQuoting(false);
  };

  const load = useCallback(async () => {
    const ticket = ++loadSequence.current;
    quoteSequence.current += 1;
    setQuote(null);
    setWallet(null);
    setDirectory(null);
    if (session === null || connectionState !== "online") return;
    setLoading(true);
    setError(null);
    try {
      const [nextWallet, nextDirectory, nextAuthorizations, nextTransactions, nextReceipts] =
        await Promise.all([
          getWalletContext(session),
          listClientCashAgents(session),
          listClientCashWithdrawalAuthorizations(session),
          listClientCashTransactions(session),
          listClientCashReceipts(session),
        ]);
      if (ticket !== loadSequence.current) return;
      setWallet(nextWallet);
      setDirectory(nextDirectory);
      setAuthorizations(nextAuthorizations);
      setTransactions(nextTransactions);
      setReceipts(nextReceipts);
    } catch (caught) {
      if (ticket !== loadSequence.current) return;
      setError(caught instanceof Error ? caught.message : "Cash Network impossible à charger.");
    } finally {
      if (ticket === loadSequence.current) setLoading(false);
    }
  }, [connectionState, session]);

  useEffect(() => {
    void load();
    return () => {
      loadSequence.current += 1;
      quoteSequence.current += 1;
    };
  }, [load]);

  useEffect(() => {
    if (session === null || connectionState !== "online" || authorization?.status !== "ACTIVE")
      return;
    const authorizationId = authorization.authorizationId;
    let mounted = true;
    const refreshStatus = async () => {
      try {
        const latest = await getClientCashWithdrawalAuthorization(session, authorizationId);
        if (!mounted) return;
        setAuthorizations((current) =>
          current.map((item) => (item.authorizationId === authorizationId ? latest : item)),
        );
        if (latest.status !== "ACTIVE") {
          setAuthorization(latest);
          await load();
        }
      } catch {
        // Les notifications et l’actualisation manuelle restent disponibles en cas d’échec.
      }
    };
    const interval = setInterval(() => void refreshStatus(), 10_000);
    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [authorization?.authorizationId, authorization?.status, connectionState, load, session]);

  const requestQuote = async () => {
    if (session === null || wallet === null || connectionState !== "online") return;
    const ticket = ++quoteSequence.current;
    setQuoting(true);
    setQuote(null);
    setError(null);
    try {
      const minor = cashAmountToMinor(amount, wallet.currencyCode);
      const nextQuote = await quoteClientCashFee(session, mode, minor);
      if (ticket === quoteSequence.current) setQuote(nextQuote);
    } catch (caught) {
      if (ticket !== quoteSequence.current) return;
      setError(caught instanceof Error ? caught.message : "Devis impossible à calculer.");
    } finally {
      if (ticket === quoteSequence.current) setQuoting(false);
    }
  };

  const authorizeWithdrawal = async () => {
    if (session === null || quote?.operationType !== "WITHDRAWAL" || selectedAgent === null) return;
    setSubmitting(true);
    setError(null);
    try {
      const created = await authorizeClientCashWithdrawal(session, selectedAgent, quote.amount);
      setAuthorization(created);
      setAuthorizations((current) => [created, ...current]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Autorisation de retrait impossible.");
    } finally {
      setSubmitting(false);
    }
  };

  const cancelAuthorization = async (authorizationId: string) => {
    if (session === null) return;
    setSubmitting(true);
    setError(null);
    try {
      await cancelClientCashWithdrawalAuthorization(session, authorizationId);
      setAuthorization((current) =>
        current?.authorizationId === authorizationId
          ? { ...current, status: "CANCELLED" }
          : current,
      );
      setAuthorizations((current) =>
        current.map((item) =>
          item.authorizationId === authorizationId ? { ...item, status: "CANCELLED" } : item,
        ),
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Annulation impossible.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitDispute = async () => {
    if (session === null || disputeTransactionId === null) return;
    setSubmitting(true);
    setError(null);
    try {
      await openClientCashDispute(session, disputeTransactionId, disputeReason);
      setDisputeTransactionId(null);
      setDisputeReason("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Contestation impossible.");
    } finally {
      setSubmitting(false);
    }
  };

  const openReceipt = async (receiptId: string) => {
    if (session === null) return;
    setSubmitting(true);
    setError(null);
    try {
      setSelectedReceipt(await getClientCashReceipt(session, receiptId));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Détail du reçu indisponible.");
    } finally {
      setSubmitting(false);
    }
  };

  const shareReceipt = async () => {
    if (selectedReceipt === null) return;
    try {
      await Share.share({ message: buildCashReceiptShareMessage(selectedReceipt) });
    } catch {
      setError("Le partage du reçu n’a pas pu être ouvert.");
    }
  };

  if (session === null)
    return <ContentState message="Connectez-vous pour accéder au Cash Network." state="empty" />;
  if (connectionState !== "online")
    return (
      <ContentState
        message="Le Cash Network nécessite une connexion pour vérifier agents, frais et disponibilité."
        state="empty"
      />
    );
  if (loading && wallet === null)
    return <ContentState message="Chargement du Cash Network…" state="loading" />;

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      <ActionButton
        accessibilityHint="Revient à l’écran précédent"
        onPress={onBack}
        variant="secondary"
      >
        Retour
      </ActionButton>
      <View style={styles.headingBlock}>
        <Text accessibilityRole="header" style={styles.title}>
          Cash Network
        </Text>
        <Text style={styles.body}>
          Dépôts et retraits chez les agents Mansa réellement actifs pour votre contexte de compte.
        </Text>
      </View>

      {error === null ? null : <ContentState message={error} state="error" />}

      <View style={styles.segmentRow}>
        {(["DEPOSIT", "WITHDRAWAL"] as const).map((value) => (
          <MotionPressable
            accessibilityLabel={value === "DEPOSIT" ? "Déposer" : "Retirer"}
            accessibilityState={{ selected: mode === value }}
            key={value}
            onPress={() => {
              setMode(value);
              invalidateQuote();
              setAuthorization(null);
            }}
            style={[styles.segment, mode === value && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, mode === value && styles.segmentTextSelected]}>
              {value === "DEPOSIT" ? "Déposer" : "Retirer"}
            </Text>
          </MotionPressable>
        ))}
      </View>

      <GlassPanel accentColor={cashTheme.accent}>
        <Text style={styles.heading}>
          {mode === "DEPOSIT" ? "Dépôt chez un agent" : "Retrait chez un agent"}
        </Text>
        <Text style={styles.body}>
          {mode === "DEPOSIT"
            ? "Vous remettez les espèces à l’agent. Le dépôt est initié par l’agent et crédité seulement après confirmation du backend ; aucune confirmation PIN ou biométrique n’est demandée dans l’app pour recevoir un dépôt."
            : "Le retrait doit être autorisé par le client selon le canal et le niveau de risque. L’agent ne remet les espèces qu’après confirmation du serveur."}
        </Text>
      </GlassPanel>

      {wallet === null ? null : (
        <GlassPanel accentColor={cashTheme.accent}>
          <Text style={styles.heading}>Vérifier les frais</Text>
          <Text style={styles.body}>Devise du wallet : {wallet.currencyCode}</Text>
          <TextInput
            accessibilityLabel="Montant de l’opération Cash"
            inputMode="decimal"
            onChangeText={(value) => {
              setAmount(value);
              invalidateQuote();
            }}
            placeholder={`Montant en ${wallet.currencyCode}`}
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            value={amount}
          />
          <ActionButton
            accessibilityHint="Demande au backend le devis de frais Cash"
            disabled={quoting}
            onPress={() => void requestQuote()}
          >
            {quoting ? "Calcul…" : "Afficher les frais"}
          </ActionButton>
          {quote === null ? null : (
            <View style={styles.quoteBlock}>
              <Text style={styles.body}>
                Montant : {formatMinorAmount(quote.amount, quote.currencyCode)}
              </Text>
              <Text style={styles.body}>
                Frais : {formatMinorAmount(quote.feeAmount, quote.currencyCode)}
              </Text>
              <Text style={styles.quoteTotal}>
                Total débité : {formatMinorAmount(quote.totalCustomerDebit, quote.currencyCode)}
              </Text>
              <Text style={styles.caption}>Tarification backend · version {quote.ruleVersion}</Text>
            </View>
          )}
          {mode === "WITHDRAWAL" && quote !== null ? (
            <ActionButton
              accessibilityHint="Crée une autorisation temporaire pour l’agent sélectionné"
              disabled={selectedAgent === null || submitting}
              onPress={() => void authorizeWithdrawal()}
            >
              {submitting ? "Autorisation…" : "Autoriser ce retrait"}
            </ActionButton>
          ) : null}
        </GlassPanel>
      )}

      {authorization?.authorizationToken === undefined ? null : (
        <GlassPanel accentColor={cashTheme.accent}>
          <Text style={styles.heading}>Code temporaire de retrait</Text>
          <Text style={styles.body}>
            Présentez ce QR uniquement à l’agent sélectionné. Il expire à l’heure indiquée et ne
            peut être utilisé qu’une fois.
          </Text>
          <View style={styles.qrFrame}>
            <QRCode size={180} value={authorization.authorizationToken} />
          </View>
          <Text selectable style={styles.codeText}>
            {authorization.authorizationToken}
          </Text>
          <Text style={styles.caption}>
            Expiration : {new Date(authorization.expiresAt).toLocaleString("fr-FR")}
          </Text>
          {authorization.status === "ACTIVE" ? (
            <ActionButton
              accessibilityHint="Annule ce code de retrait avant son utilisation"
              disabled={submitting}
              onPress={() => void cancelAuthorization(authorization.authorizationId)}
              variant="secondary"
            >
              Annuler l’autorisation
            </ActionButton>
          ) : null}
        </GlassPanel>
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.heading}>Agents disponibles</Text>
        <ActionButton
          accessibilityHint="Recharge la liste des agents"
          disabled={loading}
          onPress={() => void load()}
          variant="secondary"
        >
          Actualiser
        </ActionButton>
      </View>
      {directory === null || directory.agents.length === 0 ? (
        <GlassPanel>
          <Text style={styles.body}>
            Aucun agent actif n’est publié pour ce contexte actuellement.
          </Text>
        </GlassPanel>
      ) : (
        directory.agents.map((agent) => (
          <MotionPressable
            accessibilityHint="Sélectionne cet agent pour une autorisation de retrait"
            accessibilityLabel={`${agentTypeLabels[agent.type] ?? "Agent Mansa"}, ${agent.publicReference}`}
            accessibilityState={{ selected: selectedAgent === agent.publicReference }}
            key={agent.publicReference}
            onPress={() => {
              setSelectedAgent(agent.publicReference);
            }}
          >
            <GlassPanel
              accentColor={
                selectedAgent === agent.publicReference ? cashTheme.accent : colors.border
              }
            >
              <Text style={styles.heading}>{agentTypeLabels[agent.type] ?? "Agent Mansa"}</Text>
              <Text selectable style={styles.body}>
                Référence : {agent.publicReference}
              </Text>
              <Text style={styles.body}>Pays : {agent.countryCode}</Text>
              <Text style={styles.caption}>
                Adresse et distance non affichées : ces métadonnées publiques ne sont pas encore
                enregistrées dans le modèle Agent.
              </Text>
              <Text style={styles.agentSelection}>
                {selectedAgent === agent.publicReference ? "Agent sélectionné" : "Sélectionner"}
              </Text>
            </GlassPanel>
          </MotionPressable>
        ))
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.heading}>Autorisations récentes</Text>
      </View>
      {authorizations.length === 0 ? (
        <GlassPanel accentColor={cashTheme.accent}>
          <Text style={styles.body}>Aucune autorisation de retrait.</Text>
        </GlassPanel>
      ) : (
        authorizations.slice(0, 5).map((item) => (
          <GlassPanel key={item.authorizationId}>
            <Text style={styles.heading}>{item.status}</Text>
            <Text style={styles.body}>
              {formatMinorAmount(item.totalCustomerDebit, item.currencyCode)}
            </Text>
            <Text selectable style={styles.caption}>
              Agent : {item.agentReference}
            </Text>
            {item.status === "ACTIVE" ? (
              <ActionButton
                accessibilityHint="Annule cette autorisation de retrait active"
                disabled={submitting}
                onPress={() => void cancelAuthorization(item.authorizationId)}
                variant="secondary"
              >
                Annuler
              </ActionButton>
            ) : null}
          </GlassPanel>
        ))
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.heading}>Historique Cash</Text>
      </View>
      {transactions.length === 0 ? (
        <GlassPanel>
          <Text style={styles.body}>Aucune opération Cash.</Text>
        </GlassPanel>
      ) : (
        transactions.slice(0, 10).map((item) => (
          <GlassPanel key={item.id}>
            <Text style={styles.heading}>
              {item.operationType === "DEPOSIT" ? "Dépôt" : "Retrait"} · {item.status}
            </Text>
            <Text style={styles.quoteTotal}>
              {formatMinorAmount(item.totalCustomerAmount, item.currencyCode)}
            </Text>
            <Text selectable style={styles.caption}>
              {item.reference}
            </Text>
            <ActionButton
              accessibilityHint="Ouvre le formulaire de contestation pour cette opération"
              onPress={() => {
                setDisputeTransactionId(item.id);
              }}
              variant="secondary"
            >
              Signaler un problème
            </ActionButton>
            {disputeTransactionId === item.id ? (
              <View style={styles.quoteBlock}>
                <TextInput
                  accessibilityLabel="Motif de la contestation Cash"
                  multiline
                  onChangeText={setDisputeReason}
                  placeholder="Expliquez le problème rencontré"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, styles.disputeInput]}
                  value={disputeReason}
                />
                <ActionButton
                  accessibilityHint="Envoie cette contestation au support Mansa"
                  disabled={submitting || disputeReason.trim().length < 10}
                  onPress={() => void submitDispute()}
                >
                  Envoyer la contestation
                </ActionButton>
              </View>
            ) : null}
          </GlassPanel>
        ))
      )}

      <View style={styles.sectionHeader}>
        <Text style={styles.heading}>Reçus Cash</Text>
      </View>
      {selectedReceipt === null ? null : (
        <GlassPanel>
          <Text style={styles.heading}>Reçu vérifiable</Text>
          <Text style={styles.quoteTotal}>
            {formatMinorAmount(selectedReceipt.total, selectedReceipt.currencyCode)}
          </Text>
          <Text selectable style={styles.caption}>
            {selectedReceipt.reference}
          </Text>
          <View style={styles.qrFrame}>
            <QRCode size={180} value={selectedReceipt.verificationPayload} />
          </View>
          <ActionButton
            accessibilityHint="Ouvre le partage natif avec les données vérifiables du reçu"
            onPress={() => void shareReceipt()}
          >
            Partager le reçu
          </ActionButton>
          <ActionButton
            accessibilityHint="Ferme le détail du reçu Cash"
            onPress={() => {
              setSelectedReceipt(null);
            }}
            variant="secondary"
          >
            Fermer
          </ActionButton>
        </GlassPanel>
      )}
      {receipts.length === 0 ? (
        <GlassPanel>
          <Text style={styles.body}>Aucun reçu Cash disponible.</Text>
        </GlassPanel>
      ) : (
        receipts.slice(0, 10).map((receipt) => (
          <GlassPanel key={receipt.id}>
            <Text style={styles.heading}>
              {receipt.operationType === "DEPOSIT" ? "Reçu de dépôt" : "Reçu de retrait"}
            </Text>
            <Text style={styles.quoteTotal}>
              {formatMinorAmount(receipt.total, receipt.currencyCode)}
            </Text>
            <Text selectable style={styles.caption}>
              {receipt.reference}
            </Text>
            <Text style={styles.caption}>{new Date(receipt.issuedAt).toLocaleString("fr-FR")}</Text>
            <ActionButton
              accessibilityHint="Ouvre le détail vérifiable de ce reçu Cash"
              disabled={submitting}
              onPress={() => void openReceipt(receipt.id)}
              variant="secondary"
            >
              Voir le reçu
            </ActionButton>
          </GlassPanel>
        ))
      )}

      <GlassPanel accentColor={cashTheme.accent}>
        <Text style={styles.heading}>DAB et carte</Text>
        <Text style={styles.body}>
          Aucun inventaire DAB Client vérifié n’est encore raccordé. Mansa n’affiche donc ni faux
          distributeur ni fausse position.
        </Text>
      </GlassPanel>

      <View style={styles.footerActions}>
        <ActionButton
          accessibilityHint="Ouvre l’historique complet des opérations"
          onPress={onOpenActivity}
          variant="secondary"
        >
          Voir mon activité
        </ActionButton>
        <ActionButton
          accessibilityHint="Ouvre le support Mansa"
          onPress={onOpenSupport}
          variant="secondary"
        >
          Contacter le support
        </ActionButton>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.lg, padding: spacing.lg },
  headingBlock: { gap: spacing.xs },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  heading: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  body: { color: colors.textMuted, fontSize: typography.body, lineHeight: 23 },
  caption: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 20 },
  segmentRow: { flexDirection: "row", gap: spacing.sm },
  segment: {
    backgroundColor: cashTheme.glow,
    borderColor: cashTheme.accent,
    borderRadius: radius.pill,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  segmentSelected: { backgroundColor: cashTheme.glow, borderColor: cashTheme.accent },
  segmentText: {
    color: colors.textMuted,
    fontSize: typography.body,
    fontWeight: "700",
    textAlign: "center",
  },
  segmentTextSelected: { color: cashTheme.accent },
  input: {
    backgroundColor: colors.surfaceGlass,
    borderColor: cashTheme.accent,
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.text,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
  },
  quoteBlock: { gap: spacing.xs },
  qrFrame: {
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  codeText: { color: colors.text, fontSize: typography.caption },
  agentSelection: { color: cashTheme.accent, fontSize: typography.body, fontWeight: "800" },
  disputeInput: { minHeight: 96, paddingVertical: spacing.md, textAlignVertical: "top" },
  quoteTotal: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  sectionHeader: { gap: spacing.sm },
  footerActions: { gap: spacing.sm },
});
