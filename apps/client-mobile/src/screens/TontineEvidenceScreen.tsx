import { useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  listClientTontineDisputeEvidence,
  listClientTontineDisputes,
  listClientTontineMemberIncidentEvidence,
  type ClientTontineDisputeEvidence,
  type ClientTontineMemberIncidentEvidence,
} from "../api/tontines";
import {
  financialDocumentTypeLabel,
  listClientFinancialDocuments,
  type ClientFinancialDocument,
} from "../api/financial-documents";
import {
  TontineButton,
  TontineFact,
  TontineHeader,
  TontineSection,
  tontineColors,
  tontineStyles as styles,
} from "../components/TontinePrimitives";
import { useTontineAction } from "../hooks/useTontineAction";
import { submitTontineDisputeDocument } from "../services/tontine-support";
import { tontineDate } from "../services/tontine-journey";

export function TontineEvidenceScreen({
  session,
  connectionState,
  reference,
  recordReference,
  kind,
  onBack,
}: ClientRuntime & {
  session: ClientSession;
  reference: string;
  recordReference: string;
  kind: "dispute" | "incident";
  onBack: () => void;
}) {
  const online = connectionState === "online";
  const action = useTontineAction(`${session.accessToken}:${reference}:${recordReference}`, online);
  const [evidence, setEvidence] = useState<
    (ClientTontineDisputeEvidence | ClientTontineMemberIncidentEvidence)[]
  >([]);
  const [documents, setDocuments] = useState<ClientFinancialDocument[]>([]);
  const [canAttach, setCanAttach] = useState(false);
  const [selected, setSelected] = useState<ClientFinancialDocument | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const refresh = () => {
    setSelected(null);
    setRevision((value) => value + 1);
  };
  useEffect(() => {
    let cancelled = false;
    if (!online) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const load = async () => {
      if (kind === "incident") {
        const records = await listClientTontineMemberIncidentEvidence(
          session,
          reference,
          recordReference,
        );
        return { records, available: [] as ClientFinancialDocument[], allowed: false };
      }
      const [records, available, disputes] = await Promise.all([
        listClientTontineDisputeEvidence(session, reference, recordReference),
        listClientFinancialDocuments(session),
        listClientTontineDisputes(session, reference),
      ]);
      const dispute = disputes.find((value) => value.publicReference === recordReference);
      return {
        records,
        available,
        allowed: !!dispute && ["EVIDENCE_REQUESTED", "UNDER_REVIEW"].includes(dispute.status),
      };
    };
    void load()
      .then(({ records, available, allowed }) => {
        if (!cancelled) {
          setEvidence(records);
          setDocuments(available);
          setCanAttach(allowed);
          setBlocked(false);
        }
      })
      .catch(() => {
        if (!cancelled)
          setError("Impossible de charger les justificatifs accessibles. Actualisez.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, reference, recordReference, kind, online, revision]);
  const safe = online && !loading && !error && !blocked && !action.busy;
  const attach = () => {
    if (!selected || !safe || !canAttach) return;
    const document = selected;
    setBlocked(true);
    void action.run(
      () =>
        submitTontineDisputeDocument(session, reference, recordReference, document.publicReference),
      (records) => {
        setEvidence(records);
        setSelected(null);
        setBlocked(false);
      },
      "Justificatif enregistré et confirmé.",
    );
  };
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <TontineHeader
        title="Justificatifs"
        onBack={onBack}
        onRefresh={refresh}
        disabled={action.busy}
      />
      {loading ? <ActivityIndicator color={tontineColors.text} /> : null}
      {!online ? (
        <Text style={styles.notice}>Reconnectez-vous pour consulter les preuves.</Text>
      ) : null}
      {error || action.error ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {error || action.error}
        </Text>
      ) : null}
      {action.notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.notice}>
          {action.notice}
        </Text>
      ) : null}
      {blocked && !action.busy ? (
        <Text style={styles.notice}>Actualisez avant de renouveler l’envoi.</Text>
      ) : null}
      {evidence.map((record) => (
        <TontineSection key={record.publicReference} title={record.publicReference}>
          <TontineFact label="Déposé le" value={tontineDate(record.submittedAt)} />
          <TontineFact
            label="Document"
            value={
              "financialDocument" in record
                ? financialDocumentTypeLabel(record.financialDocument.documentType)
                : record.secureDocumentReference
            }
          />
          {record.description ? <Text style={styles.subtitle}>{record.description}</Text> : null}
        </TontineSection>
      ))}
      {!loading && !error && evidence.length === 0 ? (
        <Text style={styles.subtitle}>Aucun justificatif enregistré.</Text>
      ) : null}
      {kind === "dispute" && canAttach ? (
        <TontineSection title="Joindre un de mes documents">
          {documents.map((document) => (
            <TontineButton
              key={document.id}
              secondary={selected?.id !== document.id}
              disabled={!safe}
              onPress={() => {
                setSelected(document);
              }}
            >{`${financialDocumentTypeLabel(document.documentType)} · ${document.publicReference}`}</TontineButton>
          ))}
          {documents.length === 0 ? (
            <Text style={styles.subtitle}>
              Aucun document financier disponible dans votre compte.
            </Text>
          ) : null}
          {selected ? (
            <>
              <Text style={styles.subtitle}>
                Ce document sera transmis aux agents chargés du litige.
              </Text>
              <TontineButton disabled={!safe} onPress={attach}>
                Confirmer l’ajout du justificatif
              </TontineButton>
            </>
          ) : null}
        </TontineSection>
      ) : null}
    </ScrollView>
  );
}
