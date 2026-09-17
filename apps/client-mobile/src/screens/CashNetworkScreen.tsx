import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { GlassPanel } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  cashAmountToMinor,
  listClientCashAgents,
  quoteClientCashFee,
  type ClientCashAgentDirectory,
  type ClientCashFeeQuote,
} from "../api/cash-network";
import { formatMinorAmount, getWalletContext, type ClientWalletContext } from "../api/wallet";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { colors, radius, spacing, typography } from "../theme/tokens";

const agentTypeLabels: Record<string, string> = {
  STANDARD: "Agent Mansa",
  PREMIUM: "Agent Premium",
  PARTNER_BRANCH: "Agence partenaire",
  MANSA_BRANCH: "Agence Mansa",
};

export function CashNetworkScreen({
  connectionState,
  onBack,
  onOpenActivity,
  onOpenSupport,
  session,
}: ClientRuntime & {
  onBack: () => void;
  onOpenActivity: () => void;
  onOpenSupport: () => void;
}) {
  const [wallet, setWallet] = useState<ClientWalletContext | null>(null);
  const [directory, setDirectory] = useState<ClientCashAgentDirectory | null>(null);
  const [mode, setMode] = useState<"DEPOSIT" | "WITHDRAWAL">("WITHDRAWAL");
  const [amount, setAmount] = useState("");
  const [quote, setQuote] = useState<ClientCashFeeQuote | null>(null);
  const [loading, setLoading] = useState(false);
  const [quoting, setQuoting] = useState(false);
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
      const [nextWallet, nextDirectory] = await Promise.all([
        getWalletContext(session),
        listClientCashAgents(session),
      ]);
      if (ticket !== loadSequence.current) return;
      setWallet(nextWallet);
      setDirectory(nextDirectory);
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
        accessibilityHint="Retourne à la recherche Mansa"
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
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: mode === value }}
            key={value}
            onPress={() => {
              setMode(value);
              invalidateQuote();
            }}
            style={[styles.segment, mode === value && styles.segmentSelected]}
          >
            <Text style={[styles.segmentText, mode === value && styles.segmentTextSelected]}>
              {value === "DEPOSIT" ? "Déposer" : "Retirer"}
            </Text>
          </Pressable>
        ))}
      </View>

      <GlassPanel>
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
        <GlassPanel>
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
          <GlassPanel key={agent.publicReference}>
            <Text style={styles.heading}>{agentTypeLabels[agent.type] ?? "Agent Mansa"}</Text>
            <Text selectable style={styles.body}>
              Référence : {agent.publicReference}
            </Text>
            <Text style={styles.body}>Pays : {agent.countryCode}</Text>
            <Text style={styles.caption}>
              Adresse et distance non affichées : ces métadonnées publiques ne sont pas encore
              enregistrées dans le modèle Agent.
            </Text>
          </GlassPanel>
        ))
      )}

      <GlassPanel>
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
    backgroundColor: colors.surfaceGlass,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  segmentSelected: { backgroundColor: colors.surfaceRaised, borderColor: colors.primary },
  segmentText: {
    color: colors.textMuted,
    fontSize: typography.body,
    fontWeight: "700",
    textAlign: "center",
  },
  segmentTextSelected: { color: colors.primary },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: radius.pill,
    borderWidth: 1,
    color: colors.text,
    minHeight: 52,
    paddingHorizontal: spacing.lg,
  },
  quoteBlock: { gap: spacing.xs },
  quoteTotal: { color: colors.text, fontSize: typography.heading, fontWeight: "800" },
  sectionHeader: { gap: spacing.sm },
  footerActions: { gap: spacing.sm },
});
