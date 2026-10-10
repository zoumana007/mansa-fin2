# Preuves privées des incidents Tontine

Le backend prépare un PUT privé valable cinq minutes, confirme les métadonnées de l'objet, puis rattache le document vérifié au dossier. L'accès appartient au déclarant, au membre concerné ou au créateur, uniquement pendant l'instruction du dossier. Le document doit appartenir à l'acteur et au même incident. Une référence libre ne suffit plus.

Formats acceptés : PDF, JPEG et PNG, jusqu'à 10 MiB (limite technique). La confirmation compare taille, type déclaré, SHA-256 et chiffrement AES256. La signature interdit l'écrasement de l'objet. Les transitions persistées sont PENDING_UPLOAD → UPLOADED → ATTACHED ; les audits ne contiennent ni URL signée ni clé de stockage. Aucun paiement ou changement de membre n'est déclenché.

Configurer ensemble TONTINE_EVIDENCE_STORAGE_ENDPOINT, TONTINE_EVIDENCE_STORAGE_BUCKET, TONTINE_EVIDENCE_STORAGE_ACCESS_KEY et TONTINE_EVIDENCE_STORAGE_SECRET_KEY. Le bucket doit être privé ; HTTPS est obligatoire hors localhost. Le transport S3/MinIO est partagé avec KYC, sans partager les autorisations ni la configuration. Sans stockage configuré, le dépôt échoue explicitement.

La migration additive conserve les anciennes preuves sans leur attribuer artificiellement un document vérifié. Elle doit être appliquée avant d'exposer les routes. Les tests unitaires ne constituent pas une validation PostgreSQL/S3 réelle.

L'application mobile propose la sélection native d'un PDF/JPEG/PNG, sa description facultative et une confirmation explicite avant envoi. Elle calcule le SHA-256 des octets, dépose le fichier sans transmettre son jeton Mansa au stockage, confirme l'objet puis relit la preuve persistée. Un échec bloque le renouvellement jusqu'à actualisation. La copie créée par le sélecteur dans le cache est nettoyée après l'envoi, en cas d'échec, au remplacement du fichier ou à la sortie de l'écran ; le document original n'est jamais supprimé. L'annulation du sélecteur ne transmet rien.

`expo-document-picker` est aligné sur la version recommandée par Expo 57. Une reconstruction du client natif est nécessaire pour intégrer ce module à une application déjà compilée ; un simple rafraîchissement JavaScript ne suffit pas. Les exports de bundles ne valident pas l'autolinking ni le sélecteur sur appareil.

## Consultation privée via API

GET `v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download` est réservé au déclarant, au membre concerné et au créateur. La consultation reste possible après clôture. Le suffixe `/download/review` exige en plus la MFA et la permission de revue conformité ; ce privilège n'est jamais fourni par le client dans un paramètre.

Seules les preuves rattachées à un document confirmé ATTACHED du même incident sont téléchargeables. Les anciennes références sans document vérifié ne permettent pas de téléchargement. L'API lit le stockage privé, contrôle les métadonnées et le SHA-256 des octets effectivement reçus, borne la lecture à la taille enregistrée (10 MiB maximum) et impose un délai de 30 secondes. Elle renvoie une pièce jointe avec nom fixe, `nosniff` et `private, no-store`, sans URL signée ni clé de stockage. Un audit sans contenu sensible doit réussir avant remise du fichier. Les erreurs fournisseur sont masquées.

## Interfaces de consultation

Le bouton « Consulter ou enregistrer le justificatif » est raccordé dans l'écran mobile existant des preuves d'incident. Il télécharge uniquement depuis l'API Mansa authentifiée, accepte PDF/JPEG/PNG jusqu'à 10 MiB, refuse les redirections et les réponses incomplètes puis ouvre la feuille native de partage/enregistrement. La copie privée de cache est supprimée après fermeture de la feuille, y compris en cas d'échec. Un changement de session ou de dossier empêche l'ouverture tardive du document. Seule une copie explicitement enregistrée par l'utilisateur dans une autre application demeure.

Control expose « Incidents Tontine » uniquement avec MFA et permission `tontine.compliance.review`. L'opérateur renseigne les références Tontine et incident pour consulter le dossier accessible, puis télécharge une preuve depuis la route de revue. Cette vue ne place aucun lien de stockage ni jeton dans les URL, les fichiers ou le stockage persistant du navigateur ; les URL Blob temporaires sont révoquées. Cette vue ne remplace pas une file globale d'incidents et ne prend aucune décision de conformité.

Limites restantes : validation sur appareil et navigateur avec stockage réellement configuré, analyse antivirus/contenu et politique opérationnelle de rétention/nettoyage des dépôts abandonnés. Le contrôle d'intégrité n'est pas une analyse antivirus ni une preuve juridique de décès.
