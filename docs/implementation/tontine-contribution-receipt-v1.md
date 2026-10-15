# Tontine — reçu personnel de cotisation

## Écart résolu

Le règlement interne créait déjà un FinancialDocument PAYMENT_RECEIPT avec son
snapshot et son empreinte, mais le document restait GENERATING sans route dédiée
de consultation/téléchargement. Ce lot réutilise ce document, sans nouveau débit,
nouveau document, fournisseur ou migration.

## Preuve et accès

GET `/v1/tontines/contributions/:reference/receipt` et `/receipt/pdf` sont
authentifiés, privés et non cachables. Seul le payeur actif peut lire sa preuve ;
être membre, créateur ou opérateur ne confère pas l'accès au reçu d'autrui. La
lecture ne requiert pas que la tontine ou l'adhésion soit encore active : un
historique confirmé reste accessible après annulation, remboursement ou archivage.

Le service relit cotisation CONFIRMED, date, wallet payeur, pricing immuable et
transaction POSTED. Toutes les écritures attendues sont rapprochées : débit total,
collecte du principal, frais, commission et taxes, avec contexte pays/devise/
environnement. Le Ledger n'est jamais modifié par le reçu.

Le document original est identifié par cotisation **et transaction Ledger** pour
ne pas sélectionner un reçu de remboursement lié à la même cotisation. Absence,
doublon, document annulé ou preuve altérée bloque la lecture au lieu d'être réparé
silencieusement. Le SHA-256 historique conserve l'ordre de création des champs,
reconstruit indépendamment de l'ordre JSONB. Snapshot et empreinte ne sont pas
réécrits. Seul GENERATING devient AVAILABLE, dans la transaction sérialisable avec
audit de consultation ; le rejeu conserve la référence originale.

## Client et PDF

Le bouton de téléchargement est ajouté à l'écran de cotisation existant, seulement
pour une cotisation confirmée avec date, hors chargement/erreur et en ligne. Il
réutilise le stockage privé, le contrôle de type/signature PDF et le partage natif
existants. Aucune nouvelle page ni refonte visuelle n'est introduite.

Le PDF reprend le langage des reçus existants : référence, tontine, cotisation,
date UTC, pays/devise, principal affecté, frais, taxes, total débité, transaction et
empreinte. Il atteste le paiement initial, pas le solde courant après remboursement,
et ne se présente pas comme une facture fiscale ou une numérotation légale.

## Qualification

Tests unitaires du payeur, des preuves altérées/manquantes/dupliquées, du pricing,
du hash historique et d'un véritable PDF d'une page. Le scénario HTTP PostgreSQL
vérifie deux payeurs après remboursement et archivage, lectures concurrentes de la
même référence, PDF réel, absence de cache et refus pour co-membre/tiers/anonyme.
Le Ledger demeure inchangé. Le rendu PDF d'essai a été rasterisé et inspecté :
alignement et lisibilité contrôlés, sans chevauchement ni texte coupé.

Les tests Client vérifient route et noms de fichiers bornés ; les protections du
téléchargement privé restent partagées. Cela ne remplace pas un téléchargement
interactif sur appareil. Aucun simulateur, partenaire, migration utilisateur ou
déploiement de production n'est lancé.
