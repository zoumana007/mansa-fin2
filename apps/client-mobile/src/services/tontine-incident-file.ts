import { digestPrivateDocument, pickPrivateDocument } from "./private-document-file";
import { incidentDocumentTypes, validateIncidentSelection } from "./tontine-incident-upload";

export const digestIncidentDocument = digestPrivateDocument;
export const pickIncidentDocument = () =>
  pickPrivateDocument(incidentDocumentTypes, validateIncidentSelection);
