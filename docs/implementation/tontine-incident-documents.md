# Preuves privées des incidents Tontine

Le backend prépare un PUT privé valable cinq minutes, confirme les métadonnées de l'objet, puis rattache le document vérifié au dossier. L'accès appartient au déclarant, au membre concerné ou au créateur, uniquement pendant l'instruction du dossier. Le document doit appartenir à l'acteur et au même incident. Une référence libre ne suffit plus.

Formats acceptés : PDF, JPEG et PNG, jusqu'à 10 MiB (limite technique). La confirmation compare taille, type déclaré, SHA-256 et chiffrement AES256. La signature interdit l'écrasement de l'objet. Les transitions persistées sont PENDING_UPLOAD → UPLOADED → ATTACHED ; les audits ne contiennent ni URL signée ni clé de stockage. Aucun paiement ou changement de membre n'est déclenché.

Configurer ensemble TONTINE_EVIDENCE_STORAGE_ENDPOINT, TONTINE_EVIDENCE_STORAGE_BUCKET, TONTINE_EVIDENCE_STORAGE_ACCESS_KEY et TONTINE_EVIDENCE_STORAGE_SECRET_KEY. Le bucket doit être privé ; HTTPS est obligatoire hors localhost. Le transport S3/MinIO est partagé avec KYC, sans partager les autorisations ni la configuration. Sans stockage configuré, le dépôt échoue explicitement.

La migration additive conserve les anciennes preuves sans leur attribuer artificiellement un document vérifié. Elle doit être appliquée avant d'exposer les routes. Les tests unitaires ne constituent pas une validation PostgreSQL/S3 réelle.

Limites restantes : import mobile, consultation privée des fichiers, analyse antivirus/contenu et politique opérationnelle de rétention/nettoyage des dépôts abandonnés. Le contrôle des métadonnées n'est pas une analyse du contenu du document ni une preuve juridique de décès.
