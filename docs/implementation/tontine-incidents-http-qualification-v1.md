# Qualification HTTP des incidents Tontine

Les incidents DEATH et INCAPACITY sont exercés sur PostgreSQL temporaire, via les routes NestJS authentifiées existantes. Le groupe partagé utilisé a déjà reçu une distribution réelle dans le scénario de test ; les comptes et sessions sont des fixtures, pas une qualification de l'inscription.

Le parcours vérifie le signalement, la demande de preuve, l'entrée en revue, le refus d'approbation sans preuve vérifiée, le rejet motivé et la clôture. Il vérifie également les refus aux tiers, aux membres sans permission de revue et aux opérateurs sans MFA. Le détail de revue reste `private, no-store`. Une référence documentaire non enregistrée est refusée ; aucun document fictivement confirmé n'est ajouté.

Les membres, les tours et le solde du wallet du créateur doivent rester identiques avant et après ces deux parcours. Aucun paiement de succession, modification de parts ou remplacement automatique n'est exécuté.

## Transport documentaire local

Le parcours complémentaire utilise le SDK S3 réel et un serveur HTTP de stockage local temporaire : préparation d'URL signée, PUT d'un PNG synthétique, HEAD/GET, confirmation persistante, rattachement, approbation et téléchargement privé. Les métadonnées et l'empreinte du fichier sont vérifiées par le code applicatif existant. Une confirmation rejouée retourne le même statut ; un autre utilisateur ne peut confirmer le dépôt. Après clôture, aucun nouveau dépôt n'est accepté. Le téléchargement restitue les octets attendus avec `private, no-store` et `nosniff`, et refuse un tiers.

Les deux incidents complémentaires sont approuvés puis clos ; le retour conserve `automaticPayment: false` et exige un workflow de succession ou remplacement distinct. Les membres, tours et solde contrôlé restent inchangés. Le PNG n'est pas un justificatif juridique.

Le serveur local est un double de transport : il n'implémente ni la validation des signatures AWS ni le chiffrement réel SSE. Ses en-têtes AES256 ne certifient donc pas le chiffrement d'un fournisseur. Les credentials sont aléatoires, éphémères, uniquement dans le processus de test ; les variables d'environnement initiales sont restaurées et le serveur fermé. Aucun fournisseur ni secret permanent n'est ajouté.

Restent à qualifier un stockage externe réel, ses signatures, politiques d'accès, chiffrement et conservation, une succession réelle et la livraison de notification par un fournisseur. Les tests unitaires documentaires et de transitions restent complémentaires ; ils ne remplacent pas ces essais externes. L'architecture NestJS/Prisma et les règles métier existantes sont conservées.
