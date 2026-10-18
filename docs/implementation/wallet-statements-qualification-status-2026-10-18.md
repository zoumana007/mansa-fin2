# Relevés Wallet — bilan consolidé au 18 octobre 2026

> Mise à jour : le [raccordement privé stockage/version](wallet-private-pdf-archive-v1.md)
> est maintenant implémenté. Le bilan historique ci-dessous décrit l'état antérieur.
> L'archivage explicite utilise le PDF v2 et garde `officiallyIssued: false` ;
> sans archivage, le PDF v1 reste disponible. La conservation gouvernée et
> l'émission officielle ne sont pas closes par ce raccordement.

## Portée et preuves

Code inspecté : `ce6356af7ef04d36cc8801f8b154cbd1d4b634c5`.
Ce bilan consolide les lots d'implémentation ; il ne remplace pas le cahier officiel
`docs/account-statements-documents.md` et ne déclare ni le domaine documentaire
complet ni Mansa Client prêts pour la production.

Les résultats ci-dessous proviennent des exécutions déjà rapportées dans les lots
correspondants, pas d'une nouvelle campagne de tests exécutée pour ce bilan :

- 356 tests Client au dernier lot ; TypeScript et ESLint ciblé validés ;
- 8 tests API documentaires ciblés, build NestJS et TypeScript pilote au lot
  `b2553dc` ;
- PostgreSQL jetable/HTTP au même lot : migrations rejouées deux fois, diff Prisma
  global et scénario propriétaire/concurrence/accès interdit réussis ;
- 16 contrôles racine au lot `b2553dc`, puis contrôles sécurité/structure ciblés
  réussis dans les lots suivants.

Cela n'est pas une qualification native, un pentest, un test de charge ni une
preuve de livraison du fichier sur un téléphone.

## Parcours effectivement raccordé

| Étape | État démontré |
| --- | --- |
| Choix de période | Calendriers existants dans Mes documents ; bornes UTC explicites, fin exclue, limite synchrone de 366 jours. |
| Création | POST propriétaire, MFA et permissions dédiées ; aucun droit attribué automatiquement. |
| Capture | Snapshot persistant depuis les écritures comptabilisées, calculs exacts sans conversion monétaire flottante. |
| Reprise | Intent enregistré avant POST ; même clé après coupure, expiration ou redémarrage ; aucune relance automatique. |
| Confirmation | Identifiant documentaire validé et conservé ; compatibilité avec les anciennes confirmations. |
| Consultation | Liste et détails propriétaires ; ouverture directe du relevé confirmé sans recherche dans les 100 derniers documents. |
| Synchronisation | Actualisation après confirmation, erreurs visibles, réponses périmées écartées. |
| PDF | Copie privée paginée produite depuis le snapshot ; téléchargement et partage natif raccordés. |
| CSV | Export serveur raccordé au partage natif ; aucune recomposition des montants sur le téléphone. |
| Contrôles Client | Destination, référence, MIME/préfixe, taille réelle et longueur non compressée contrôlés ; métadonnées validées. |
| Accès et audit | Autorisation propriétaire/MFA/permissions, audit des téléchargements et empreinte des octets côté serveur. |
| Réseau JSON | Délai Client de 30 secondes, incluant la lecture du corps ; expiration distincte d'une annulation serveur. |

Le document reste une **copie privée non signée et non archivée**, avec statut
serveur `GENERATING`. Un bouton utilisable ne constitue pas une émission officielle.

## Ce qui reste explicitement ouvert

1. Validation visuelle et native : création, reprise après fermeture réelle,
   enregistrement et partage PDF/CSV sur appareil, cas de réseau dégradé.
2. Vérification des rôles autorisés et de la configuration MFA dans l'environnement
   de test choisi, sans contourner les contrôles pour faciliter une démonstration.
3. Périodes interprétées dans le fuseau de référence du compte et presets locaux ;
   le formulaire UTC actuel n'est pas présenté comme cette politique complète.
4. Sélection de plusieurs wallets ; le formulaire actuel utilise le compte principal.
5. Reprise métier d'un refus définitif, distinct d'une confirmation réseau incertaine :
   une demande incertaine ne doit pas être supprimée pour forcer une nouvelle clé.
6. Rétention des confirmations locales, comportement à la déconnexion et copies
   natives déjà téléchargées : ne pas inventer une purge des documents utilisateur.
7. Archivage objet chiffré des relevés et versions persistantes des fichiers.
8. Identité émettrice, template/logo réglementaire validés, signature/scellement et
   critères d'émission officielle selon les règles applicables.
9. Rétention centrale, legal hold, purge autorisée et audit de conservation.
10. Génération mensuelle/volumineuse, tâches asynchrones, supervision et reprise.
11. Administration Control, partage révocable et vérification publique limitée.
12. Autres familles documentaires du cahier : attestations, coordonnées réelles,
    relevés d'autres produits/acteurs ; ce lot Wallet ne les couvre pas implicitement.

## Prochain bloc technique cohérent : archivage privé versionné

Avancée après ce bilan : le [transport d'écriture objet immuable](private-document-immutable-write-v1.md)
est désormais implémenté et testé isolément. Le raccordement des relevés et des
versions en base n'est pas encore réalisé ; ce progrès ne clôt pas les points 7 à 9.
Le [modèle PDF privé v2](wallet-private-pdf-v2.md) est également préparé et contrôlé
visuellement ; il n'est pas encore utilisé par les routes ni déclaré archivé.

Points d'appui déjà présents :

- `PrivateDocumentStorage` pour transport S3-compatible, chiffrement AES256 demandé,
  métadonnées et relecture vérifiée ;
- `FinancialDocumentVersion` pour hash, type, taille et clé d'artefact ;
- snapshot Wallet immuable et renderers PDF/CSV existants.

Séquence à suivre avant tout statut officiel :

1. Rapprocher le contrat de version/format avec le modèle existant : une version
   actuelle possède une seule clé d'artefact ; ne pas confondre remplacement
   documentaire et variantes PDF/CSV.
2. Définir le namespace des relevés et leur configuration distincte, sans réutiliser
   silencieusement un bucket KYC/Tontine et sans ajouter de secret au dépôt.
3. Implémenter une écriture conditionnelle immuable avec chiffrement et hash,
   puis relecture vérifiée avant enregistrement de la version.
4. Prévoir concurrence, erreur stockage/base et artefact orphelin sans annoncer
   une version disponible avant sa persistance fiable.
5. Tester dans un stockage et une base isolés ; ne pas exiger des API partenaires
   bancaires pour ce transport documentaire interne.
6. Conserver la qualification « privée » jusqu'à validation séparée des conditions
   d'émission officielle, de signature et de conservation.

Ce bilan n'ajoute aucune configuration active, migration, permission, dépendance
ou nouvelle interface. Aucun simulateur ni déploiement n'a été lancé.
