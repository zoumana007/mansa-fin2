import type { ClientSession } from "../api/client-session";
import { downloadClientTontineIncidentEvidence } from "../api/tontine-incident-download";

export interface IncidentDownloadDevice {
  available(): Promise<boolean>;
  create(
    bytes: Uint8Array<ArrayBuffer>,
    extension: string,
  ): Promise<{ uri: string; dispose(): Promise<void> }>;
  share(uri: string, contentType: string): Promise<void>;
}

/** A downloaded copy survives only until the native sharing sheet closes. */
export async function shareIncidentEvidence(
  session: ClientSession,
  group: string,
  incident: string,
  evidence: string,
  device: IncidentDownloadDevice,
  stillCurrent: () => boolean,
  fetcher: typeof fetch = fetch,
) {
  if (!stillCurrent()) return;
  if (!(await device.available())) throw new Error("Le partage de documents est indisponible.");
  if (!stillCurrent()) return;
  const result = await downloadClientTontineIncidentEvidence(
    session,
    group,
    incident,
    evidence,
    fetcher,
  );
  if (!stillCurrent()) return;
  const file = await device.create(result.bytes, result.extension);
  try {
    if (stillCurrent()) await device.share(file.uri, result.contentType);
  } finally {
    await file.dispose();
  }
}
