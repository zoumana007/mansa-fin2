# Wallet — PDF privé du relevé capturé v1

> État historique du lot PDF initial. Le raccordement Client a depuis été livré ;
> consulter le [bilan consolidé au 18 octobre 2026](wallet-statements-qualification-status-2026-10-18.md)
> pour l'état actuel et les restes. Les résultats de qualification ci-dessous
> restent ceux du lot initial.

## Portée

Complément du [parcours CSV](wallet-statement-csv-capture-v1.md), dans le domaine
FinancialDocument existant. Le renderer `wallet-pdf-v1` lit le même snapshot
persistant et vérifié ; il ne relit pas le Ledger pour recalculer les montants.
Aucun changement de schéma ou de permission n'est nécessaire dans ce lot.

Le PDF est une **copie privée non signée et non archivée**, pas une émission
officielle. Cette mention est visible sur chaque page et dans les métadonnées.
Le statut `GENERATING`, `officiallyIssued=false`, `artifactArchived=false` et
l'absence de version d'artefact sont conservés. Aucun numéro fiscal, sceau,
QR public ou preuve de titularité n'est inventé.

## Rendu

Paysage A4, pages numérotées, en-têtes et totaux répétés, période et capture UTC,
wallet masqué, devise, soldes d'ouverture/clôture, crédits/débits, dates de valeur
et de comptabilisation et références d'écriture. Les montants sont mis en forme
depuis les chaînes d'atomes, sans conversion monétaire en Number ni arrondi.

Le texte reste sélectionnable. Les montants très longs sont répartis sur plusieurs
lignes sans perte, et les lignes de tableau changent de page avant débordement.
Les caractères du modèle français utilisent les polices standard existantes du
projet. La marque texte MANSA est conservée comme sur les reçus existants ; le
template final, le logo approuvé et les mentions réglementaires restent à valider
pour une émission officielle. Aucun nouveau logo n'est créé par ce lot.

Les dates de métadonnées proviennent de la capture. Pour le modèle v1 actuel,
un même snapshot et une même référence produisent les mêmes octets. Une évolution
future doit conserver v1 ou introduire une nouvelle version, pas le modifier
silencieusement comme s'il s'agissait d'un artefact déjà archivé.

## API, audit et Client

`GET /v1/financial-documents/me/wallet-statements/:reference/pdf`
requiert MFA et `statement.export.self`, comme le CSV. L'autorisation propriétaire,
la vérification d'intégrité et l'audit sont mutualisés entre les deux formats.
L'audit conserve l'empreinte réelle du fichier, le template et la taille.
Un échec de l'audit ne remet pas de fichier. Cet événement de téléchargement
serveur n'est pas une preuve de livraison provider ou d'enregistrement par l'utilisateur.

Réponse binaire PDF avec `private, no-store`, `nosniff` et nom contrôlé. Une autre
identité, un rôle insuffisant, une session sans MFA ou un document invalidé ne
peuvent pas télécharger le PDF. Une écriture tardive ne modifie pas le fichier
d'une capture existante.

L'adaptateur Client `downloadAndShareWalletStatementPdf` réutilise le téléchargement,
la validation du PDF et le partage natif privés existants. Référence opaque bornée,
nom stable, HTTPS hors loopback et absence de credentials/query dans la destination.
**Aucun écran ou bouton n'est raccordé** : le prochain branchement doit respecter
la validation écran par écran demandée par l'utilisateur.

## Qualification

- 916 tests API réussis, un test optionnel ignoré ; 314 tests Client réussis.
- 16 contrôles racine réussis ; build NestJS, TypeScript, ESLint et formatage ciblé.
- PostgreSQL/HTTP complet réussi : permissions, MFA/IDOR, PDF binaire privé, audit
  du hash/template, stabilité après écriture tardive, zéro artefact officiel créé
  et refus après invalidation. Migrations rejouées et diff Prisma global vérifiés.
- Tests de pagination, copie vide, grands montants, intégrité, métadonnées et
  octets reproductibles. Rendu manuel de 5 000 lignes réussi, environ 1,1 Mo ;
  ce constat local n'est ni un SLO de production ni un test de charge.
- PDF de contrôle rendu en PNG : trois pages normales et un cas à 78 chiffres
  inspectés. Un séparateur trop proche du texte a été corrigé avant la revue
  finale. Ce contrôle technique n'est pas une validation visuelle utilisateur.

Les documents de contrôle sont synthétiques et temporaires, pas des relevés de
clients. Aucun aperçu d'application, migration de base utilisateur, activation de
journal partagé ou déploiement production n'est effectué.

## Restes

Branchement dans un écran validé, génération de la demande depuis le Client,
stockage chiffré/versionné, émission officielle et identité autorisée, signature,
vérification publique limitée, politiques pays/fuseau/rétention, tâches volumineuses
et mensuelles et administration Control restent des travaux distincts.
