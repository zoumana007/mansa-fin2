-- Private PDF archival does not grant a role or authorize official issuance.
-- PrismaUnsupportedStart
CREATE FUNCTION protect_private_wallet_pdf_version() RETURNS trigger AS $$
DECLARE d RECORD;
BEGIN
  IF TG_OP<>'INSERT' AND (OLD.template_version='wallet-private-pdf-v2' OR OLD.reason='PRIVATE_WALLET_PDF_ARCHIVE_V1') THEN
    RAISE EXCEPTION 'Private Wallet PDF versions are immutable';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.template_version='wallet-private-pdf-v2' OR NEW.reason='PRIVATE_WALLET_PDF_ARCHIVE_V1') THEN
    RAISE EXCEPTION 'Private Wallet PDF versions must be inserted immutably';
  END IF;
  IF TG_OP='INSERT' AND (NEW.template_version='wallet-private-pdf-v2' OR NEW.reason='PRIVATE_WALLET_PDF_ARCHIVE_V1') THEN
    SELECT status,source_snapshot INTO d FROM financial_documents WHERE id=NEW.document_id;
    IF NOT FOUND OR d.status::TEXT<>'GENERATING' OR d.source_snapshot->>'kind' IS DISTINCT FROM 'WALLET_LEDGER_STATEMENT_V1'
      OR NEW.template_version<>'wallet-private-pdf-v2' OR NEW.reason IS DISTINCT FROM 'PRIVATE_WALLET_PDF_ARCHIVE_V1'
      OR NEW.version_number<>1 OR NEW.locale<>'fr-FR' OR NEW.artifact_content_type<>'application/pdf'
      OR NEW.content_hash !~ '^[a-f0-9]{64}$' OR NEW.artifact_byte_size<=5 OR NEW.artifact_byte_size>33554432
      OR NEW.generated_at IS DISTINCT FROM (d.source_snapshot->>'capturedAt')::TIMESTAMPTZ
      OR NEW.artifact_storage_key IS DISTINCT FROM ('wallet-statements/'||NEW.document_id::TEXT||'/wallet-private-pdf-v2/'||NEW.content_hash||'.pdf') THEN
      RAISE EXCEPTION 'Invalid private Wallet PDF version';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER private_wallet_pdf_version_guard BEFORE INSERT OR UPDATE OR DELETE ON financial_document_versions
  FOR EACH ROW EXECUTE FUNCTION protect_private_wallet_pdf_version();

CREATE FUNCTION prevent_private_wallet_pdf_official_issuance() RETURNS trigger AS $$
BEGIN
  IF NEW.source_snapshot->>'kind'='WALLET_LEDGER_STATEMENT_V1' AND NEW.status::TEXT IN ('ISSUED','AVAILABLE')
    AND EXISTS (SELECT 1 FROM financial_document_versions WHERE document_id=NEW.id AND template_version='wallet-private-pdf-v2')
    AND NOT EXISTS (SELECT 1 FROM financial_document_versions WHERE document_id=NEW.id AND template_version<>'wallet-private-pdf-v2') THEN
    RAISE EXCEPTION 'Private Wallet PDF archival is not official issuance';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER private_wallet_pdf_no_official_issuance BEFORE UPDATE ON financial_documents
  FOR EACH ROW EXECUTE FUNCTION prevent_private_wallet_pdf_official_issuance();
-- PrismaUnsupportedEnd
