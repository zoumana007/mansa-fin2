-- Add the refined presentation; preserve historical v2/v3/v4 archives and snapshots.
-- PrismaUnsupportedStart
CREATE OR REPLACE FUNCTION protect_portrait_wallet_statement_model() RETURNS trigger AS $$
BEGIN
  IF NEW.source_snapshot->>'kind'='WALLET_LEDGER_STATEMENT_V1'
    AND NEW.source_snapshot ? 'pdfPresentation'
    AND (NEW.source_snapshot->>'pdfPresentation' IS NULL OR NEW.source_snapshot->>'pdfPresentation' NOT IN ('wallet-private-portrait-pdf-v4','wallet-private-refined-pdf-v5')) THEN
    RAISE EXCEPTION 'Unsupported Wallet PDF presentation';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE FUNCTION protect_refined_wallet_statement_model() RETURNS trigger AS $$
BEGIN
  IF NEW.source_snapshot->>'pdfPresentation'='wallet-private-refined-pdf-v5'
    AND (NEW.source_snapshot->>'templateVersion' IS NULL OR NEW.source_snapshot->>'templateVersion' NOT IN ('wallet-csv-v1','wallet-csv-v2')) THEN
    RAISE EXCEPTION 'Refined PDF requires a supported statement snapshot';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER wallet_statement_refined_model BEFORE INSERT ON financial_documents
  FOR EACH ROW EXECUTE FUNCTION protect_refined_wallet_statement_model();

CREATE OR REPLACE FUNCTION protect_private_wallet_pdf_version() RETURNS trigger AS $$
DECLARE d RECORD; expected_template TEXT; expected_reason TEXT;
BEGIN
  IF TG_OP<>'INSERT' AND (OLD.template_version IN ('wallet-private-pdf-v2','wallet-private-calendar-pdf-v3','wallet-private-portrait-pdf-v4','wallet-private-refined-pdf-v5')
    OR OLD.reason IN ('PRIVATE_WALLET_PDF_ARCHIVE_V1','PRIVATE_WALLET_PDF_ARCHIVE_V2','PRIVATE_WALLET_PDF_ARCHIVE_V3','PRIVATE_WALLET_PDF_ARCHIVE_V4')) THEN
    RAISE EXCEPTION 'Private Wallet PDF versions are immutable';
  END IF;
  IF TG_OP='UPDATE' AND (NEW.template_version IN ('wallet-private-pdf-v2','wallet-private-calendar-pdf-v3','wallet-private-portrait-pdf-v4','wallet-private-refined-pdf-v5')
    OR NEW.reason IN ('PRIVATE_WALLET_PDF_ARCHIVE_V1','PRIVATE_WALLET_PDF_ARCHIVE_V2','PRIVATE_WALLET_PDF_ARCHIVE_V3','PRIVATE_WALLET_PDF_ARCHIVE_V4')) THEN
    RAISE EXCEPTION 'Private Wallet PDF versions must be inserted immutably';
  END IF;
  IF TG_OP='INSERT' AND (NEW.template_version IN ('wallet-private-pdf-v2','wallet-private-calendar-pdf-v3','wallet-private-portrait-pdf-v4','wallet-private-refined-pdf-v5')
    OR NEW.reason IN ('PRIVATE_WALLET_PDF_ARCHIVE_V1','PRIVATE_WALLET_PDF_ARCHIVE_V2','PRIVATE_WALLET_PDF_ARCHIVE_V3','PRIVATE_WALLET_PDF_ARCHIVE_V4')) THEN
    SELECT status,source_snapshot INTO d FROM financial_documents WHERE id=NEW.document_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invalid private Wallet PDF parent'; END IF;
    expected_template := CASE
      WHEN d.source_snapshot->>'pdfPresentation'='wallet-private-refined-pdf-v5' THEN 'wallet-private-refined-pdf-v5'
      WHEN d.source_snapshot->>'pdfPresentation'='wallet-private-portrait-pdf-v4' THEN 'wallet-private-portrait-pdf-v4'
      WHEN d.source_snapshot->>'templateVersion'='wallet-csv-v2' THEN 'wallet-private-calendar-pdf-v3'
      ELSE 'wallet-private-pdf-v2' END;
    expected_reason := CASE expected_template
      WHEN 'wallet-private-refined-pdf-v5' THEN 'PRIVATE_WALLET_PDF_ARCHIVE_V4'
      WHEN 'wallet-private-portrait-pdf-v4' THEN 'PRIVATE_WALLET_PDF_ARCHIVE_V3'
      WHEN 'wallet-private-calendar-pdf-v3' THEN 'PRIVATE_WALLET_PDF_ARCHIVE_V2'
      ELSE 'PRIVATE_WALLET_PDF_ARCHIVE_V1' END;
    IF d.status::TEXT<>'GENERATING' OR d.source_snapshot->>'kind' IS DISTINCT FROM 'WALLET_LEDGER_STATEMENT_V1'
      OR NEW.template_version<>expected_template OR NEW.reason IS DISTINCT FROM expected_reason
      OR (d.source_snapshot->>'templateVersion'='wallet-csv-v2' AND jsonb_typeof(d.source_snapshot->'calendarPeriod') IS DISTINCT FROM 'object')
      OR NEW.version_number<>1 OR NEW.locale<>'fr-FR' OR NEW.artifact_content_type<>'application/pdf'
      OR NEW.content_hash !~ '^[a-f0-9]{64}$' OR NEW.artifact_byte_size<=5 OR NEW.artifact_byte_size>33554432
      OR NEW.generated_at IS DISTINCT FROM (d.source_snapshot->>'capturedAt')::TIMESTAMPTZ
      OR NEW.artifact_storage_key IS DISTINCT FROM ('wallet-statements/'||NEW.document_id::TEXT||'/'||expected_template||'/'||NEW.content_hash||'.pdf') THEN
      RAISE EXCEPTION 'Invalid private Wallet PDF version';
    END IF;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION prevent_private_wallet_pdf_official_issuance() RETURNS trigger AS $$
BEGIN
  IF NEW.source_snapshot->>'kind'='WALLET_LEDGER_STATEMENT_V1' AND NEW.status::TEXT IN ('ISSUED','AVAILABLE')
    AND EXISTS (SELECT 1 FROM financial_document_versions WHERE document_id=NEW.id AND template_version IN ('wallet-private-pdf-v2','wallet-private-calendar-pdf-v3','wallet-private-portrait-pdf-v4','wallet-private-refined-pdf-v5'))
    AND NOT EXISTS (SELECT 1 FROM financial_document_versions WHERE document_id=NEW.id AND template_version NOT IN ('wallet-private-pdf-v2','wallet-private-calendar-pdf-v3','wallet-private-portrait-pdf-v4','wallet-private-refined-pdf-v5')) THEN
    RAISE EXCEPTION 'Private Wallet PDF archival is not official issuance';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
-- PrismaUnsupportedEnd
