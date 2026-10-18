# Wallet — capture persistante et export CSV privé v1

## Référence et périmètre

Le cahier `docs/account-statements-documents.md` a été lu intégralement, sections
1 à 81, avec le contrat Wallet/Ledger et le contrat de remise documentaire.
Ce lot utilise le domaine `FinancialDocument` existant, sans moteur financier
parallèle et sans modification des documents officiels.

Il livre le parcours **serveur** d'un extrait comptable Wallet mono-devise :
capture persistante, lecture et CSV à la demande. Ce n'est pas encore le moteur
documentaire complet ni une émission officielle signée/archivée. Aucun écran
supplémentaire n'est modifié et aucun aperçu n'est lancé.

## Source et conservation financière

Une transaction PostgreSQL `RepeatableRead` lit le wallet propriétaire, les
écritures et leurs transactions POSTED. Les dates de valeur délimitent la période
`[periodStart, periodEnd)` et la date de comptabilisation borne la capture.
Soldes d'ouverture/clôture et lignes proviennent du même snapshot transactionnel.

Les calculs utilisent les atomes Ledger en BigInt : solde d'ouverture + crédits
- débits = solde de clôture. Chaque solde courant est vérifié ; un agrégat
indépendant recontrôle la clôture. Aucun montant disponible, hold, frais, change,
signature ou statut partenaire n'est inventé. L'export n'écrit pas dans le Ledger.

Le snapshot conserve identifiants des écritures, dates UTC, devise, précision,
version du calcul/template, bornes, date de capture et empreinte canonique.
Une écriture tardive ne modifie pas un snapshot ni ses octets CSV. Une nouvelle
clé produit une nouvelle capture ; elle ne remplace pas silencieusement l'ancienne.

## API et accès

Sous `/v1/financial-documents/me` :

- `POST wallets/:walletId/statements` : `periodStart`, `periodEnd`, `requestKey` UUID v4 ;
- `GET wallet-statements/:reference` : capture vérifiée et propriétaire ;
- `GET wallet-statements/:reference/csv` : téléchargement binaire privé.

Chaque route exige MFA et sa permission SELF dédiée : `statement.generate.self`,
`statement.read.self` ou `statement.export.self`. Les permissions sont enregistrées
mais **aucun rôle ne les reçoit automatiquement**. Un rôle global ne contourne
jamais la vérification du propriétaire du wallet/document.

La clé est liée à l'acteur ; réutiliser cette clé pour un autre wallet ou une
autre période est refusé. La concurrence crée un seul document. L'audit de
capture est atomique avec le document ; lecture et téléchargement sont audités.
Le téléchargement n'est retourné qu'après réussite de son audit.

Réponses `private, no-store`, `nosniff` et nom de fichier dérivé d'une référence
contrôlée. Aucun lien public, grant externe, email ou livraison provider n'est créé.

## CSV v1

UTF-8, fins de ligne CRLF, colonnes stables et versionnées : identité du document,
période/capture UTC, devise séparée, référence de ligne, dates, direction, montant
et solde. Les montants sont des décimales non localisées en unités majeures, sans
flottant. Les soldes négatifs canoniques restent des nombres, pas des expressions.
Les cellules textuelles sont échappées et neutralisées contre les formules.

Les libellés libres, notes privées, données carte et secrets ne sont pas exportés.
L'empreinte des octets réellement remis est conservée dans l'audit de téléchargement.

## Bornes et statut documentaire

Ce parcours synchrone accepte des bornes UTC explicites, sur au plus 366 jours,
avec au plus 5 000 lignes. Ce sont des limites techniques de cette première
implémentation, pas une nouvelle politique produit de rétention ou de calendrier.
Un dépassement est refusé avant persistance ; aucun relevé partiel n'est présenté
comme complet et aucun job asynchrone inexistant n'est annoncé.

Le document reste `GENERATING`, avec `officiallyIssued=false` et
`artifactArchived=false`. Aucune `FinancialDocumentVersion` n'est fabriquée avec
une fausse clé de stockage. La protection SQL fige l'identité et le snapshot,
interdit leur suppression et refuse `ISSUED`/`AVAILABLE` sans version d'artefact.
Un document invalidé n'est plus téléchargeable par ce parcours.

## Qualification

- 913 tests API réussis, un test optionnel ignoré ; 16 contrôles racine réussis.
- Build NestJS, TypeScript pilote, ESLint et formatage ciblé vérifiés.
- PostgreSQL jetable : historique déployé deux fois et diff Prisma global vide.
- HTTP réel : permissions, MFA, IDOR, entrées supplémentaires, demandes concurrentes,
  conservation exacte de 50,5, idempotence, changement de période refusé, CSV privé,
  audit/hash, écriture tardive, nouvelle capture, immutabilité, refus d'émission
  sans artefact et invalidation du téléchargement.
- Tests purs : cohérence financière, doublons/ordre, périodes invalides, bornes,
  grands montants, décimales XOF/EUR/KWD et neutralisation CSV.

## Restes explicites

Évolution suivante : le [PDF privé v1](wallet-statement-private-pdf-v1.md) est
désormais disponible côté serveur avec un adaptateur Client, sans émission
officielle ni changement d'écran. Les restes ci-dessous décrivent le lot CSV initial.

Branchement Client dans un écran validé, PDF et contrôle visuel, rendu/localisation
et identité titulaire autorisée, artefacts chiffrés/versionnés, émission officielle,
vérification publique limitée, politiques pays/fuseau/rétention, jobs volumineux
et mensuels, partage révocable et administration Control restent distincts.
Aucune base utilisateur n'est migrée, aucun journal fractionnaire partagé n'est
activé et aucun déploiement production n'est effectué par ce lot.
