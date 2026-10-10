import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, TextInput, StyleSheet } from "react-native";
import type { ClientRuntime, ClientSession } from "../api/client-session";
import {
  listClientTontineDisputeEvidence,
  listClientTontineDisputes,
  listClientTontineMemberIncidentEvidence,
  listClientTontineMemberIncidents,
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
import { pickIncidentDocument, digestIncidentDocument } from "../services/tontine-incident-file";
import { shareIncidentEvidence } from "../services/tontine-incident-download";
import { incidentDownloadDevice } from "../services/tontine-incident-download-device";
import {
  submitIncidentDocument,
  type IncidentDocumentSelection,
} from "../services/tontine-incident-upload";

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
  const action = useTontineAction(
    `${session.accessToken}:${reference}:${recordReference}:${kind}`,
    online,
  );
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
  const [file, setFile] = useState<IncidentDocumentSelection | null>(null);
  const [description, setDescription] = useState("");
  const fileRef = useRef<IncidentDocumentSelection | null>(null);
  const scope = `${session.accessToken}:${reference}:${recordReference}:${kind}`;
  const currentScope = useRef<string | null>(scope);
  currentScope.current = scope;
  useEffect(() => {
    currentScope.current = scope;
    setFile(null);
    setDescription("");
    return () => {
      currentScope.current = null;
      const previous = fileRef.current;
      fileRef.current = null;
      if (previous) void previous.dispose().catch(() => undefined);
    };
  }, [scope]);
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
        const [records, incidents] = await Promise.all([
          listClientTontineMemberIncidentEvidence(session, reference, recordReference),
          listClientTontineMemberIncidents(session, reference),
        ]);
        const incident = incidents.find((value) => value.publicReference === recordReference);
        return {
          records,
          available: [] as ClientFinancialDocument[],
          allowed:
            !!incident &&
            ["REPORTED", "EVIDENCE_REQUIRED", "UNDER_REVIEW"].includes(incident.status),
        };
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
  const openEvidence = (evidenceReference: string) => {
    if (!safe) return;
    void action.run(
      async () => {
        try {
          await shareIncidentEvidence(
            session,
            reference,
            recordReference,
            evidenceReference,
            incidentDownloadDevice,
            () => currentScope.current === scope,
          );
        } catch {
          if (currentScope.current === scope)
            setError(
              "Ce justificatif n’a pas pu être ouvert. Vérifiez votre session puis actualisez. Une ancienne référence sans fichier vérifié n’est pas téléchargeable.",
            );
        }
      },
      () => undefined,
      "",
    );
  };
  const chooseFile = () => {
    if (!safe || !canAttach) return;
    void action.run(
      async () => {
        const next = await pickIncidentDocument();
        if (next && currentScope.current !== scope) {
          await next.dispose();
          return null;
        }
        if (next) {
          await fileRef.current?.dispose();
          fileRef.current = next;
        }
        return next;
      },
      (next) => {
        if (next) setFile(next);
      },
      "",
    );
  };
  const attachFile = () => {
    if (!file || !safe || !canAttach) return;
    const selectedFile = file;
    setBlocked(true);
    setFile(null);
    fileRef.current = null;
    void action.run(
      () =>
        submitIncidentDocument(
          session,
          reference,
          recordReference,
          selectedFile,
          {
            digest: digestIncidentDocument,
            upload: globalThis.fetch,
          },
          description,
        ),
      (records) => {
        setEvidence(records);
        setDescription("");
        setBlocked(false);
      },
      "Justificatif enregistré et confirmé.",
    );
  };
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
          {kind === "incident" ? (
            <TontineButton
              secondary
              disabled={!safe}
              onPress={() => {
                openEvidence(record.publicReference);
              }}
            >
              Consulter ou enregistrer le justificatif
            </TontineButton>
          ) : null}
        </TontineSection>
      ))}
      {!loading && !error && evidence.length === 0 ? (
        <Text style={styles.subtitle}>Aucun justificatif enregistré.</Text>
      ) : null}
      {kind === "incident" && canAttach ? (
        <TontineSection title="Joindre un justificatif">
          <Text style={styles.subtitle}>
            PDF, JPEG ou PNG · 10 Mo maximum. Ce document sera accessible aux personnes autorisées à
            traiter le dossier.
          </Text>
          <TontineButton disabled={!safe} secondary onPress={chooseFile}>
            {file ? "Changer de document" : "Choisir un document"}
          </TontineButton>
          {file ? (
            <>
              <TontineFact label="Document sélectionné" value={file.name} />
              <TextInput
                accessibilityLabel="Description du justificatif, facultative"
                placeholder="Description facultative"
                placeholderTextColor={tontineColors.muted}
                style={evidenceStyles.input}
                value={description}
                onChangeText={setDescription}
                editable={safe}
                maxLength={1000}
                multiline
              />
              <TontineButton disabled={!safe} onPress={attachFile}>
                Confirmer l’envoi du justificatif
              </TontineButton>
            </>
          ) : null}
        </TontineSection>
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
const evidenceStyles = StyleSheet.create({
  input: {
    color: tontineColors.text,
    backgroundColor: tontineColors.surface,
    borderColor: tontineColors.border,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 14,
    minHeight: 48,
    fontSize: 14,
  },
});
