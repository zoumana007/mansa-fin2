# Preuves privées des incidents Tontine

Le backend prépare un PUT privé valable cinq minutes, vérifie l'objet, puis rattache le document confirmé au dossier. Le dépôt est réservé au déclarant, au membre concerné ou au créateur, uniquement pendant l'instruction du dossier. Le document doit appartenir à l'acteur et au même incident. Une référence libre ne suffit plus.

Formats acceptés : PDF, JPEG et PNG, jusqu'à 10 MiB (limite technique). La confirmation compare taille, type déclaré, SHA-256 et chiffrement AES256, puis lit les octets via le transport privé borné. Leur empreinte et leur taille effectives doivent correspondre aux valeurs enregistrées. Le contrôle `signature-v1` exige un en-tête PDF 1.0–1.7 ou 2.0 suivi d'une fin de ligne, la signature PNG complète ou le début JPEG SOI/marker. Ce contrôle de signature n'est pas un parseur complet du format, une vérification juridique ni une analyse antivirus. La signature du PUT interdit l'écrasement de l'objet. Les transitions persistées sont PENDING_UPLOAD → UPLOADED → ATTACHED ; les audits ne contiennent ni URL signée ni clé de stockage. Aucun paiement ou changement de membre n'est déclenché.

La confirmation vérifie à nouveau les droits et l'état de l'incident dans la transaction finale. Une fermeture pendant la lecture empêche la confirmation. Les conflits de sérialisation Prisma P2034 sont repris au maximum trois fois avec le même mécanisme que les autres mutations Tontine ; seuls les traitements de base sont rejoués, pas la lecture du stockage. Une confirmation concurrente identique déjà persistée est renvoyée sans second audit ; un changement de hash, taille, type ou clé de stockage reste un conflit. Les erreurs métier et stockage ne sont pas rejouées aveuglément.

Configurer ensemble TONTINE_EVIDENCE_STORAGE_ENDPOINT, TONTINE_EVIDENCE_STORAGE_BUCKET, TONTINE_EVIDENCE_STORAGE_ACCESS_KEY et TONTINE_EVIDENCE_STORAGE_SECRET_KEY. Le bucket doit être privé ; HTTPS est obligatoire hors localhost. Le transport S3/MinIO est partagé avec KYC, sans partager les autorisations ni la configuration. Sans stockage configuré, le dépôt échoue explicitement.

La migration additive conserve les anciennes preuves sans leur attribuer artificiellement un document vérifié. Elle doit être appliquée avant d'exposer les routes. Les tests unitaires ne constituent pas une validation PostgreSQL/S3 réelle.

L'application mobile propose la sélection native d'un PDF/JPEG/PNG, sa description facultative et une confirmation explicite avant envoi. Elle calcule le SHA-256 des octets, dépose le fichier sans transmettre son jeton Mansa au stockage, confirme l'objet puis relit la preuve persistée. Un échec bloque le renouvellement jusqu'à actualisation. La copie créée par le sélecteur dans le cache est nettoyée après l'envoi, en cas d'échec, au remplacement du fichier ou à la sortie de l'écran ; le document original n'est jamais supprimé. L'annulation du sélecteur ne transmet rien.

`expo-document-picker` est aligné sur la version recommandée par Expo 57. Une reconstruction du client natif est nécessaire pour intégrer ce module à une application déjà compilée ; un simple rafraîchissement JavaScript ne suffit pas. Les exports de bundles ne valident pas l'autolinking ni le sélecteur sur appareil.

## Consultation privée via API

GET `v1/tontines/:publicReference/member-incidents/:incidentReference/evidence/:evidenceReference/download` est réservé au déclarant, au membre concerné et au créateur. La consultation reste possible après clôture. Le suffixe `/download/review` exige en plus la MFA et la permission de revue conformité ; ce privilège n'est jamais fourni par le client dans un paramètre.

Seules les preuves rattachées à un document confirmé ATTACHED du même incident sont téléchargeables. Les anciennes références sans document vérifié ne permettent pas de téléchargement. L'API lit le stockage privé, contrôle les métadonnées, le SHA-256 des octets effectivement reçus et leur signature de format, borne la lecture à la taille enregistrée (10 MiB maximum) et impose un délai de 30 secondes. Ce contrôle s'applique aussi aux documents attachés avant l'ajout du contrôle de signature. Elle renvoie une pièce jointe avec nom fixe, `nosniff` et `private, no-store`, sans URL signée ni clé de stockage. Un audit sans contenu sensible doit réussir avant remise du fichier. Les erreurs fournisseur sont masquées.

## Interfaces de consultation

Le bouton « Consulter ou enregistrer le justificatif » est raccordé dans l'écran mobile existant des preuves d'incident. Il télécharge uniquement depuis l'API Mansa authentifiée, accepte PDF/JPEG/PNG jusqu'à 10 MiB, refuse les redirections et les réponses incomplètes puis ouvre la feuille native de partage/enregistrement. La copie privée de cache est supprimée après fermeture de la feuille, y compris en cas d'échec. Un changement de session ou de dossier empêche l'ouverture tardive du document. Seule une copie explicitement enregistrée par l'utilisateur dans une autre application demeure.

Control expose « Incidents Tontine » uniquement avec MFA et permission `tontine.compliance.review`. L'opérateur renseigne les références Tontine et incident ou sélectionne un dossier de la file décrite ci-dessous, puis télécharge une preuve depuis la route de revue. Cette vue ne place aucun lien de stockage ni jeton dans les URL, les fichiers ou le stockage persistant du navigateur ; les URL Blob temporaires sont révoquées. Les décisions restent celles du workflow de conformité existant.

Limites restantes : validation sur appareil et navigateur avec stockage réellement configuré, analyse antivirus/contenu et politique opérationnelle de rétention/nettoyage des dépôts abandonnés. Le contrôle d'intégrité n'est pas une analyse antivirus ni une preuve juridique de décès.

## File de revue des incidents dans Mansa Control

La consultation conformité dispose d’une file paginée de 50 dossiers, protégée par authentification, MFA et permission `tontine.compliance.review`. L’environnement est obligatoire ; le pays et le statut sont facultatifs. Sans statut explicite, seuls les dossiers signalés, en attente de justificatifs et en revue sont retournés. Le curseur est limité au même environnement et pays ; l’ordre utilise la date de signalement puis l’identifiant interne, sans exposer ce dernier.

La liste ne contient ni pièces privées, ni clés de stockage, ni motif sensible. Sélectionner une ligne renseigne les références du formulaire existant ; « Consulter le dossier » charge son motif, son état et ses justificatifs. Les actions proposées suivent les transitions existantes du serveur. Approuver ou rejeter exige un motif. Après succès, l’état est relu ; après erreur, le dossier doit être rechargé avant une autre décision. Aucun paiement automatique n’est déclenché.

Les tests unitaires et compilations ne remplacent pas une validation opérationnelle PostgreSQL, navigateur et stockage privé. L’indexation et les performances de cette file doivent être mesurées sur le volume de production ; aucune migration ni réécriture métier n’est introduite par ce raccordement.

## Sécurité des décisions de revue

L’approbation exige au moins un justificatif lié à un document confirmé `ATTACHED` du même incident. Une ancienne référence libre, un document non confirmé, encore en dépôt ou appartenant à un autre incident ne satisfait pas ce contrôle. Ce lien technique ne constitue ni une preuve juridique ni une analyse antivirus : la décision documentée reste humaine.

Les transitions et leur audit utilisent une transaction sérialisable. Seuls les conflits Prisma P2034 sont repris, trois tentatives maximum. Une décision concurrente qui a déjà changé l’état est refusée sans seconde décision ; une erreur métier n’est pas rejouée. L’action et le motif sont aussi validés dans le service, pas uniquement dans le contrôleur HTTP. Aucun solde, bénéficiaire ou paiement n’est modifié par ce workflow.
