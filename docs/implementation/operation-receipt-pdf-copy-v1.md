# Copies PDF de consultation des reçus paiement et transfert

## Périmètre livré

Les reçus existants étaient exposés en JSON. Deux téléchargements PDF privés sont ajoutés :

- `GET /v1/payments/me/receipts/:receiptId/pdf`
- `GET /v1/transfers/me/receipts/:receiptId/pdf`

Le contrôleur réutilise le `getSelfReceipt` existant : payeur ou propriétaire du commerçant
pour un paiement, expéditeur ou destinataire pour un transfert. Les permissions self-read
existantes et la validation UUID sont maintenues. Réponses `private, no-store`, `nosniff`,
type `application/pdf`, nom de téléchargement fixe sans donnée fournie par l'utilisateur.
Les routes publiques de vérification ne servent aucun PDF privé.

La copie affiche le logo Mansa approuvé, le total, les frais, les taxes du transfert,
les identités déjà masquées, la contrepartie autorisée, le statut provenant du reçu et
la date d'émission. Les références longues sont en annexe. Le lien de vérification
cliquable réutilise uniquement le payload existant, strictement validé par type de reçu.
Le QR existant reste dans l'écran de reçu ; aucun faux QR n'est ajouté au PDF.

L'icône de partage de l'écran de reçu d'activité télécharge désormais cette copie PDF,
puis ouvre la feuille native d'enregistrement/partage via le téléchargeur privé existant.
Un verrou synchrone empêche les doubles lancements. En cas d'erreur PDF, le partage texte
antérieur reste proposé comme solution de repli. Aucun nouvel écran n'est dessiné.
Les autres historiques et le partage texte utilitaire restent inchangés.

## Précision et sécurité

Les montants sont les unités mineures du reçu, pas les atomes étendus des relevés Ledger.
Le formatage suit les décimales de la devise sans conversion des montants en `Number`.
L'équilibre montant + frais (+ taxes) = total est vérifié en `BigInt`.
Les copies incohérentes ou non émises sont refusées. Aucun mouvement d'argent n'est créé.
Les heures sont en UTC, avec horodatage complet en annexe. Les sauts de ligne et les longs
messages sont paginés. La source est clonée avant le premier I/O pour empêcher sa mutation.
Le téléchargeur privé conserve les contrôles d'origine, MIME, taille et signature PDF.

## Limites explicites

Ce PDF est une **copie de consultation non signée**, pas une nouvelle émission officielle.
Il ne crée pas de `FinancialDocumentVersion` et n'est pas archivé. Les noms et messages
proviennent des relations actuelles du reçu : leurs changements peuvent modifier une copie
ultérieure. Aucune promesse d'identité historique ou de permanence des octets n'est faite.
Les dates de métadonnées PDF reprennent l'émission du reçu ; ce n'est pas une nouvelle date
d'émission juridique. Les copies hors production portent un indicateur d'environnement de test.

Le modèle n'intègre pas encore les mentions légales administrables, le branding dynamique,
un scellement, une signature ou la conservation probante exigés pour les documents officiels.
Ces exigences du cahier des charges restent ouvertes et ne sont pas simulées.
La police Helvetica couvre le latin disponible dans WinAnsi. Un nom non représentable
(alphabet non couvert, emoji, etc.) est refusé avec une erreur explicite ; il n'est jamais
translittéré, effacé ou remplacé silencieusement. Une police Unicode embarquée adaptée
et son façonnage restent nécessaires avant de prétendre à une couverture multilingue complète.
L'aperçu PDF natif intégré distinct et les autres points d'entrée des historiques restent
à raccorder ; le lot présent concerne le téléchargement/partage depuis le reçu d'activité.

## Vérification

Tests de rendu déterministe pour une même entrée, cohérence financière, références invalides,
liens hors Mansa, alphabet non pris en charge, messages longs, contrôles d'accès des routes,
URL et noms de fichiers Client. Aperçus produits avec des données de démonstration uniquement.
Aucune migration ni nouvelle dépendance. Aucun déploiement et aucun simulateur lancés.
