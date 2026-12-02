import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { GlassPanel, MotionPressable } from "@mansa/mobile-ui";
import type { ClientRuntime } from "../api/client-session";
import {
  financialDocumentStatusLabel,
  canRequestPrivateWalletStatement,
  financialDocumentTypeLabel,
  getClientFinancialDocument,
  listClientFinancialDocumentPage,
  appendClientFinancialDocumentPage,
  type ClientFinancialDocument,
} from "../api/financial-documents";
import { ActionButton } from "../components/ActionButton";
import { ContentState } from "../components/ContentState";
import { WalletStatementRequestPanel } from "../components/WalletStatementRequestPanel";
import { createDocumentRequestGate } from "../utils/document-request-gate";
import type { RequestedWalletStatement } from "../api/wallet-statements";
import {
  archiveWalletStatement,
  readWalletStatementConfirmation,
  isPrivateWalletPdfTemplate,
} from "../api/wallet-statement-archive";
import { createPrivateWalletStatementRequest } from "../services/wallet-statement-request";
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
  return (
    <FinancialDocumentsContent
      key={`${props.session.apiBaseUrl}:${props.session.payerWalletId}`}
      {...props}
    />
  );
}

function FinancialDocumentsContent({
  connectionState,
  onBack,
  session,
}: ClientRuntime & { onBack: () => void }) {
  const [documents, setDocuments] = useState<ClientFinancialDocument[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const listLock = useRef<symbol | null>(null);
  const [selected, setSelected] = useState<ClientFinancialDocument | null>(null);
  const [loading, setLoading] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [archiveNotice, setArchiveNotice] = useState<string | null>(null);
  const documentOperation = useRef<symbol | null>(null);
  const [requests] = useState(createDocumentRequestGate);
  const load = useCallback(async () => {
    if (session === null || connectionState !== "online") return;
    const current = requests.begin("list");
    const lock = Symbol();
    listLock.current = lock;
    setLoading(true);
    setListError(null);
    try {
      const result = await listClientFinancialDocumentPage(session);
      if (current()) {
        setDocuments(result.documents);
        setNextCursor(result.nextCursor);
      }
    } catch (caught) {
      if (current())
        setListError(caught instanceof Error ? caught.message : "Documents indisponibles.");
    } finally {
      if (listLock.current === lock) listLock.current = null;
      if (current()) setLoading(false);
    }
  }, [connectionState, session, requests]);
  const loadMore = async () => {
    if (
      session === null ||
      documents === null ||
      nextCursor === null ||
      loading ||
      listLock.current !== null
    )
      return;
    const lock = Symbol();
    listLock.current = lock;
    const current = requests.begin("list");
    setLoading(true);
    setListError(null);
    try {
      const page = await listClientFinancialDocumentPage(session, nextCursor);
      if (current()) {
        const combined = appendClientFinancialDocumentPage(documents, page);
        setDocuments(combined);
        setNextCursor(page.nextCursor);
      }
    } catch (caught) {
      if (current())
        setListError(
          caught instanceof Error
            ? caught.message
            : "La suite des documents est indisponible. Réessayez.",
        );
    } finally {
      if (listLock.current === lock) listLock.current = null;
      if (current()) setLoading(false);
    }
  };
  useEffect(() => {
    setArchiving(false);
    setArchiveNotice(null);
    setOpening(null);
    void load();
    return () => {
      requests.invalidate();
    };
  }, [load, requests]);

  const open = useCallback(
    async (
      document: Pick<ClientFinancialDocument, "id"> &
        Partial<Pick<ClientFinancialDocument, "publicReference">>,
      confirmedReference?: string,
    ) => {
      if (session === null) return false;
      if (confirmedReference === undefined) requests.invalidate("confirmed");
      const reference = confirmedReference ?? document.publicReference;
      const current = requests.begin("detail");
      requests.invalidate("download");
      requests.invalidate("archive");
      setArchiveNotice(null);
      setError(null);
      setOpening(document.id);
      try {
        const result = await getClientFinancialDocument(session, document.id);
        if (result.id !== document.id)
          throw new Error("Le document retourné ne correspond pas à votre sélection.");
        if (reference !== undefined && result.publicReference !== reference)
          throw new Error("Le document retourné ne correspond pas à la référence attendue.");
        if (!current()) return false;
        setSelected(result);
        return true;
      } catch (caught) {
        if (current())
          setError(caught instanceof Error ? caught.message : "Document indisponible.");
        return false;
      } finally {
        if (current()) setOpening(null);
      }
    },
    [session, requests],
  );

  const handleConfirmed = useCallback(
    async (result: RequestedWalletStatement) => {
      const current = requests.begin("confirmed");
      await load();
      if (current() && result.documentId !== undefined) {
        const opened = await open({ id: result.documentId }, result.publicReference);
        if (opened && current() && result.artifactArchived)
          setArchiveNotice(
            "Copie privée archivée et vérifiée. Elle reste non signée et non officielle.",
          );
      }
    },
    [load, open, requests],
  );

  const downloadDocument = async (format: "pdf" | "csv" = "pdf") => {
    if (session === null || selected === null || documentOperation.current !== null) return;
    const privateStatement = canRequestPrivateWalletStatement(selected);
    if (format === "csv" && !privateStatement) return;
    if (
      !privateStatement &&
      (selected.documentType !== "SUBSCRIPTION_INVOICE" || selected.subscriptionInvoice === null)
    )
      return;
    const operation = Symbol();
    documentOperation.current = operation;
    const current = requests.begin("download");
    setDownloading(true);
    setError(null);
    try {
      if (privateStatement) {
        if (format === "csv")
          await downloadAndShareWalletStatementCsv(session, selected.publicReference, current);
        else await downloadAndShareWalletStatementPdf(session, selected.publicReference, current);
      } else if (selected.subscriptionInvoice !== null) {
        await downloadAndShareSubscriptionInvoicePdf(
          session,
          selected.subscriptionInvoice.publicReference,
          current,
        );
      }
    } catch (caught) {
      if (current())
        setError(caught instanceof Error ? caught.message : "Le document est indisponible.");
    } finally {
      if (documentOperation.current === operation) {
        documentOperation.current = null;
        setDownloading(false);
      }
    }
  };

  const archiveDocument = async () => {
    if (
      session === null ||
      selected === null ||
      !canRequestPrivateWalletStatement(selected) ||
      documentOperation.current !== null
    )
      return;
    const operation = Symbol();
    documentOperation.current = operation;
    const current = requests.begin("archive");
    const document = selected;
    setArchiving(true);
    setArchiveNotice(null);
    setError(null);
    try {
      const flow = await createPrivateWalletStatementRequest(session);
      if (!current()) return;
      const saved = await flow.restore();
      if (!current()) return;
      if (saved?.confirmed?.publicReference === document.publicReference) {
        if (saved.confirmed.documentId !== undefined && saved.confirmed.documentId !== document.id)
          throw new Error("Le relevé enregistré ne correspond pas à votre sélection.");
        await flow.archive(document.publicReference);
      } else {
        const confirmation = await readWalletStatementConfirmation(session, document);
        if (!current()) return;
        await archiveWalletStatement(session, confirmation);
      }
      if (!current()) return;
      setArchiveNotice(
        "Copie privée archivée et vérifiée. Elle reste non signée et non officielle.",
      );
      const refreshed = await getClientFinancialDocument(session, document.id);
      if (refreshed.publicReference !== document.publicReference)
        throw new Error("Le document actualisé ne correspond pas à votre sélection.");
      if (current()) setSelected(refreshed);
      if (current()) await load();
    } catch (caught) {
      if (current())
        setError(
          caught instanceof Error
            ? caught.message
            : "Archivage non confirmé. Réessayez sur le même relevé.",
        );
    } finally {
      if (current()) setArchiving(false);
      if (documentOperation.current === operation) documentOperation.current = null;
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
        <ActionButton
          accessibilityHint="Retourne à la liste des documents"
          disabled={archiving}
          onPress={() => {
            requests.invalidate("detail");
            requests.invalidate("download");
            requests.invalidate("archive");
            documentOperation.current = null;
            setArchiveNotice(null);
            setDownloading(false);
            setSelected(null);
            setError(null);
          }}
          variant="secondary"
        >
          Retour aux documents
        </ActionButton>
        <GlassPanel accentColor={theme.accent} style={styles.card}>
          <Text style={styles.reference}>{selected.publicReference}</Text>
          <Text style={styles.status}>{financialDocumentStatusLabel(selected.status)}</Text>
          <Detail label="Émis le" value={dateLabel(selected.issuedAt)} />
          <Detail
            label="Période"
            value={`${dateLabel(selected.periodStart)} — ${dateLabel(selected.periodEnd)}`}
          />
          <Detail label="Pays" value={selected.countryCode} />
          <Detail label="Devise" value={selected.currencyCode ?? "Non applicable"} />
          {version === null ? null : (
            <>
              <Detail
                label="Version"
                value={`v${String(version.versionNumber)} · ${version.locale}`}
              />
              <Detail label="Généré le" value={dateLabel(version.generatedAt)} />
            </>
          )}
        </GlassPanel>
        {canRequestPrivateWalletStatement(selected) ||
        (selected.documentType === "SUBSCRIPTION_INVOICE" &&
          selected.subscriptionInvoice !== null) ? (
          <>
            <ActionButton
              accessibilityHint="Télécharge le document puis ouvre les options d’enregistrement ou de partage de l’appareil"
              disabled={downloading || archiving}
              onPress={() => void downloadDocument()}
            >
              {downloading
                ? "Téléchargement…"
                : canRequestPrivateWalletStatement(selected)
                  ? "Télécharger la copie privée PDF"
                  : "Télécharger le PDF"}
            </ActionButton>
            {canRequestPrivateWalletStatement(selected) ? (
              <ActionButton
                accessibilityHint="Télécharge le relevé CSV puis ouvre le partage natif"
                disabled={downloading || archiving}
                onPress={() => void downloadDocument("csv")}
                variant="secondary"
              >
                Exporter la copie privée CSV
              </ActionButton>
            ) : null}
            {canRequestPrivateWalletStatement(selected) ? (
              <ActionButton
                accessibilityHint="Archive ou vérifie cette copie privée sans créer un nouveau relevé"
                disabled={downloading || archiving}
                onPress={() => void archiveDocument()}
                variant="secondary"
              >
                {archiving
                  ? "Archivage…"
                  : isPrivateWalletPdfTemplate(version?.templateVersion)
                    ? "Vérifier l’archive privée"
                    : "Archiver la copie privée"}
              </ActionButton>
            ) : null}
            {archiveNotice === null ? null : (
              <Text accessibilityLiveRegion="polite" style={styles.notice}>
                {archiveNotice}
              </Text>
            )}
            <Text style={styles.notice}>
              {canRequestPrivateWalletStatement(selected)
                ? "Copie privée non signée : ce relevé ne constitue pas une attestation officielle. Choisissez ensuite où l’enregistrer ou le partager."
                : "La facture est téléchargée dans Mansa, puis vous choisissez « Enregistrer dans Fichiers » ou une autre destination sûre."}
            </Text>
          </>
        ) : (
          <Text style={styles.notice}>
            Le téléchargement apparaîtra ici lorsque ce type de document disposera d’un fichier
            signé et autorisé.
          </Text>
        )}
        {error === null ? null : <ContentState message={error} state="error" />}
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>
        Mes documents
      </Text>
      <Text style={styles.intro}>Relevés, reçus et documents de votre compte.</Text>
      <ActionButton accessibilityHint="Retourne au profil" onPress={onBack} variant="secondary">
        Retour
      </ActionButton>
      <WalletStatementRequestPanel
        key={`${session.apiBaseUrl}:${session.payerWalletId}`}
        session={session}
        onConfirmed={handleConfirmed}
      />
      {loading && documents === null ? (
        <ContentState message="Chargement des documents…" state="loading" />
      ) : null}
      {listError === null ? null : <ContentState message={listError} state="error" />}
      {error === null ? null : <ContentState message={error} state="error" />}
      {opening === null ? null : <ContentState message="Ouverture du document…" state="loading" />}
      {!loading && listError === null && documents?.length === 0 ? (
        <ContentState message="Aucun document pour le moment." state="empty" />
      ) : null}
      {documents?.map((document) => (
        <MotionPressable
          accessibilityHint="Ouvre les informations du document"
          accessibilityRole="button"
          key={document.id}
          onPress={() => void open(document)}
          style={styles.pressable}
        >
          <GlassPanel accentColor={theme.accent} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.documentType}>
                {financialDocumentTypeLabel(document.documentType)}
              </Text>
              <Text style={styles.status}>{financialDocumentStatusLabel(document.status)}</Text>
            </View>
            <Text style={styles.reference}>{document.publicReference}</Text>
            <Text style={styles.caption}>
              {document.issuedAt === null ? "Créé le" : "Émis le"}{" "}
              {dateLabel(document.issuedAt ?? document.createdAt)}
            </Text>
          </GlassPanel>
        </MotionPressable>
      ))}
      {nextCursor === null ? null : (
        <ActionButton
          accessibilityHint="Charge la page suivante de vos documents sans effacer la liste actuelle"
          disabled={loading}
          onPress={() => void loadMore()}
          variant="secondary"
        >
          {loading ? "Chargement…" : "Charger plus"}
        </ActionButton>
      )}
      <ActionButton
        accessibilityHint="Actualise les documents depuis Mansa"
        disabled={loading}
        onPress={() => void load()}
        variant="secondary"
      >
        Actualiser
      </ActionButton>
    </ScrollView>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, gap: spacing.md, padding: spacing.lg },
  title: { color: colors.text, fontSize: typography.title, fontWeight: "800" },
  intro: { color: colors.textMuted, fontSize: typography.body, lineHeight: 22 },
  pressable: { borderRadius: radius.lg },
  card: { gap: spacing.sm },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", gap: spacing.sm },
  documentType: { color: colors.text, fontSize: typography.heading, fontWeight: "700", flex: 1 },
  status: { color: theme.accent, fontSize: typography.caption, fontWeight: "800" },
  reference: { color: colors.textMuted, fontSize: typography.caption },
  caption: { color: colors.textMuted, fontSize: typography.caption },
  detail: { borderTopColor: colors.border, borderTopWidth: 1, gap: 2, paddingTop: spacing.sm },
  detailLabel: { color: colors.textMuted, fontSize: typography.caption },
  detailValue: { color: colors.text, fontSize: typography.body, fontWeight: "600" },
  notice: { color: colors.textMuted, fontSize: typography.caption, lineHeight: 18 },
});
