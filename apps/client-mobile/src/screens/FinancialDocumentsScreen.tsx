import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  financialDocumentStatusLabel,
  canRequestPrivateWalletStatement,
  financialDocumentTypeLabel,
  getClientFinancialDocument,
  listClientFinancialDocuments,
  type ClientFinancialDocument,
} from "../api/financial-documents";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { WalletStatementRequestPanel } from "../components/WalletStatementRequestPanel";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import type { RequestedWalletStatement } from "../api/wallet-statements";
import { downloadAndShareSubscriptionInvoicePdf } from "../services/subscription-invoice-pdf";
import { downloadAndShareWalletStatementPdf } from "../services/wallet-statement-pdf";
import { downloadAndShareWalletStatementCsv } from "../services/wallet-statement-csv";
import { clientSpaceThemes, colors, radius, spacing, typography } from "../theme/tokens";

const theme = clientSpaceThemes.home;

function dateLabel(value: string | null) {
  return value === null ? "—" : new Date(value).toLocaleDateString("fr-FR");
}

export function FinancialDocumentsScreen(props: ClientRuntime & { onBack: () => void }) {
  if (props.session === null || props.connectionState !== "online") {
    return <ContentState message="Connectez-vous pour consulter vos documents." state="empty" />;
  }
  return <FinancialDocumentsContent key={`${props.session.apiBaseUrl}:${props.session.payerWalletId}`} {...props} />;
}

function FinancialDocumentsContent({
  connectionState,
  onBack,
  session,
}: ClientRuntime & { onBack: () => void }) {
  const [documents, setDocuments] = useState<ClientFinancialDocument[] | null>(null);
  const [selected, setSelected] = useState<ClientFinancialDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const downloadLock = useRef(false);
  const [requests] = useState(createDocumentRequestGate);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = requests.begin("list");
    setLoading(true);
    setError(null);
    try {
      const result = await listClientFinancialDocuments(session);
      if (current()) setDocuments(result);
    } catch (caught) {
      if (current()) setError(caught instanceof Error ? caught.message : "Documents indisponibles.");
    } finally {
      if (current()) setLoading(false);
    }
  }, [connectionState, session, requests]);
  useEffect(() => {
    void load();
    return () => { requests.invalidate(); };
  }, [load, requests]);

  const open = useCallback(async (document: Pick<ClientFinancialDocument, "id">, reference?: string) => {
    if (session === null) return;
    const current = requests.begin("detail");
    requests.invalidate("download");
    setError(null);
    try {
      const result = await getClientFinancialDocument(session, document.id);
      if (result.id !== document.id) throw new Error("Le document retourné ne correspond pas à votre sélection.");
      if (reference !== undefined && result.publicReference !== reference) throw new Error("Le relevé retourné ne correspond pas à la confirmation.");
      if (current()) setSelected(result);
    } catch (caught) {
      if (current()) setError(caught instanceof Error ? caught.message : "Document indisponible.");
    }
  }, [session, requests]);

  const handleConfirmed = useCallback(async (result: RequestedWalletStatement) => {
    const current = requests.begin("confirmed");
    await load();
    if (current() && result.documentId !== undefined) await open({ id: result.documentId }, result.publicReference);
  }, [load, open, requests]);

  const downloadDocument = async (format: "pdf" | "csv" = "pdf") => {
    if (session === null || selected === null || downloadLock.current) return;
    const privateStatement = canRequestPrivateWalletStatement(selected);
    if (format === "csv" && !privateStatement) return;
    if (!privateStatement && (selected.documentType !== "SUBSCRIPTION_INVOICE" || selected.subscriptionInvoice === null)) return;
    downloadLock.current = true;
    const current = requests.begin("download");
    setDownloading(true);
    setError(null);
    try {
      if (privateStatement) {
        if (format === "csv") await downloadAndShareWalletStatementCsv(session, selected.publicReference);
        else await downloadAndShareWalletStatementPdf(session, selected.publicReference);
      } else if (selected.subscriptionInvoice !== null) {
        await downloadAndShareSubscriptionInvoicePdf(session, selected.subscriptionInvoice.publicReference);
      }
    } catch (caught) {
      if (current()) setError(caught instanceof Error ? caught.message : "Le document est indisponible.");
    } finally {
      setDownloading(false);
      downloadLock.current = false;
    }
  };

  if (session === null || connectionState !== "online") {
    return <ContentState message="Connectez-vous pour consulter vos documents." state="empty" />;
  }
  if (selected !== null) {
    const version = selected.versions[0] ?? null;
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text accessibilityRole="header" style={styles.title}>
          {financialDocumentTypeLabel(selected.documentType)}
        </Text>
        <ActionButton accessibilityHint="Retourne à la liste des documents" onPress={() => { requests.invalidate("detail"); requests.invalidate("download"); setDownloading(false); setSelected(null); setError(null); }} variant="secondary">
          Retour aux documents
        </ActionButton>
        <GlassPanel accentColor={theme.accent} style={styles.card}>
          <Text style={styles.reference}>{selected.publicReference}</Text>
          <Text style={styles.status}>{financialDocumentStatusLabel(selected.status)}</Text>
          <Detail label="Émis le" value={dateLabel(selected.issuedAt)} />
          <Detail label="Période" value={`${dateLabel(selected.periodStart)} — ${dateLabel(selected.periodEnd)}`} />
          <Detail label="Pays" value={selected.countryCode} />
          <Detail label="Devise" value={selected.currencyCode ?? "Non applicable"} />
          {version === null ? null : (
            <>
              <Detail label="Version" value={`v${String(version.versionNumber)} · ${version.locale}`} />
              <Detail label="Généré le" value={dateLabel(version.generatedAt)} />
            </>
          )}
        </GlassPanel>
        {canRequestPrivateWalletStatement(selected) || (selected.documentType === "SUBSCRIPTION_INVOICE" && selected.subscriptionInvoice !== null) ? (
          <>
            <ActionButton
              accessibilityHint="Télécharge le document puis ouvre les options d’enregistrement ou de partage de l’appareil"
              disabled={downloading}
              onPress={() => void downloadDocument()}
            >
              {downloading ? "Téléchargement…" : canRequestPrivateWalletStatement(selected) ? "Télécharger la copie privée PDF" : "Télécharger le PDF"}
            </ActionButton>
            {canRequestPrivateWalletStatement(selected) ? (
              <ActionButton accessibilityHint="Télécharge le relevé CSV puis ouvre le partage natif" disabled={downloading} onPress={() => void downloadDocument("csv")} variant="secondary">
                Exporter la copie privée CSV
              </ActionButton>
            ) : null}
            <Text style={styles.notice}>
              {canRequestPrivateWalletStatement(selected)
                ? "Copie privée non signée et non archivée : ce relevé ne constitue pas une attestation officielle. Choisissez ensuite où l’enregistrer ou le partager."
                : "La facture est téléchargée dans Mansa, puis vous choisissez « Enregistrer dans Fichiers » ou une autre destination sûre."}
            </Text>
          </>
        ) : (
          <Text style={styles.notice}>
            Le téléchargement apparaîtra ici lorsque ce type de document disposera d’un fichier signé et autorisé.
          </Text>
        )}
        {error === null ? null : <ContentState message={error} state="error" />}
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>Mes documents</Text>
      <Text style={styles.intro}>Relevés, reçus et documents de votre compte.</Text>
      <ActionButton accessibilityHint="Retourne au profil" onPress={onBack} variant="secondary">Retour</ActionButton>
      <WalletStatementRequestPanel key={`${session.apiBaseUrl}:${session.payerWalletId}`} session={session} onConfirmed={handleConfirmed} />
      {loading && documents === null ? <ContentState message="Chargement des documents…" state="loading" /> : null}
      {error === null ? null : <ContentState message={error} state="error" />}
      {documents?.length === 0 ? <ContentState message="Aucun document pour le moment." state="empty" /> : null}
      {documents?.map((document) => (
        <MotionPressable accessibilityHint="Ouvre les informations du document" accessibilityRole="button" key={document.id} onPress={() => void open(document)} style={styles.pressable}>
          <GlassPanel accentColor={theme.accent} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.documentType}>{financialDocumentTypeLabel(document.documentType)}</Text>
              <Text style={styles.status}>{financialDocumentStatusLabel(document.status)}</Text>
            </View>
            <Text style={styles.reference}>{document.publicReference}</Text>
            <Text style={styles.caption}>{document.issuedAt === null ? "Créé le" : "Émis le"} {dateLabel(document.issuedAt ?? document.createdAt)}</Text>
          </GlassPanel>
        </MotionPressable>
      ))}
      <ActionButton accessibilityHint="Actualise les documents depuis Mansa" disabled={loading} onPress={() => void load()} variant="secondary">Actualiser</ActionButton>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return <View style={styles.detail}><Text style={styles.detailLabel}>{label}</Text><Text style={styles.detailValue}>{value}</Text></View>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  intro: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  pressable: { borderRadius: radius.lg }, card: { gap: spacing.sm },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  documentType: { color: colors.text, fontSize: typography.heading, fontWeight: "700", flex: 1 },
  status: { color: theme.accent, fontSize: typography.caption, fontWeight: "800" },
  reference: { color: colors.textMuted, fontSize: typography.caption }, caption: { color: colors.textMuted, fontSize: typography.caption },
  detail: { borderTopColor: colors.border, borderTopWidth: 1, gap: 2, paddingTop: spacing.sm },
  detailLabel: { color: colors.textMuted, fontSize: typography.caption }, detailValue: { color: colors.text, fontSize: typography.body, fontWeight: "600" },
  notice: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
});
