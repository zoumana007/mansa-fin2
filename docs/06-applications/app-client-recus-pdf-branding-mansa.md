# App Client — Reçus PDF brandés MANSA depuis une transaction

## Décision produit

Dans l’app Client MANSA, lorsqu’un utilisateur effectue un paiement ou une autre opération éligible, il doit pouvoir ouvrir la transaction depuis l’activité, consulter ses détails puis toucher **Reçu / Justificatif** afin de générer et afficher un document PDF officiel correspondant à cette opération.

Ce comportement doit faire partie du parcours normal de détail d’une transaction et ne doit pas être limité à un centre documentaire séparé.

## Parcours obligatoire

```text
Accueil / Activité
→ sélectionner une transaction
→ Détails de la transaction
→ Reçu / Justificatif
→ génération du PDF
→ aperçu PDF intégré dans l’app
→ téléchargement / partage / envoi selon les droits disponibles
```

Le bouton `Reçu / Justificatif` n’est affiché que pour une opération éligible. Les états de chargement, génération, succès et erreur doivent être gérés proprement.

## Présentation du PDF

Le reçu généré doit être un véritable document MANSA, avec une mise en page professionnelle comparable à un relevé ou justificatif bancaire. Il ne doit pas être une simple capture d’écran du détail de transaction.

Le document doit inclure au minimum, lorsque les informations existent et peuvent légalement être affichées :

- le **logo MANSA** et l’identité visuelle MANSA ;
- le titre du document, par exemple `Reçu de paiement`, `Reçu de transfert` ou `Justificatif de transaction` ;
- la date de génération ;
- l’identité du client selon les règles de confidentialité ;
- les informations de compte/adresse autorisées ;
- la référence MANSA unique ;
- la date et l’heure de l’opération ;
- le commerçant, bénéficiaire ou contrepartie ;
- le service ou motif lorsque disponible ;
- le statut de la transaction ;
- le moyen de paiement ou wallet utilisé sous forme non sensible ;
- le montant, la devise, les frais et le total payé ;
- les références partenaire/commerçant lorsque pertinentes ;
- les mentions légales et coordonnées d’assistance configurées ;
- la pagination ;
- un QR code ou mécanisme de vérification lorsque cette fonction est activée.

Aucun PAN complet, CVV, PIN, secret ou token sensible ne doit apparaître.

## Branding et templates administrables

Le branding des reçus et justificatifs doit être pilotable depuis l’Admin. L’Admin doit pouvoir gérer des templates versionnés par type de document, pays, langue, produit et éventuellement partenaire.

Les paramètres administrables comprennent notamment : logo MANSA, co-branding autorisé, titres, couleurs, typographies, champs visibles, ordre des sections, mentions légales, pied de page, coordonnées d’assistance, QR de vérification et formats de date/devise.

Une modification de template ne doit jamais altérer silencieusement un document officiel déjà émis : les documents existants conservent leur version et leur empreinte.

## Aperçu dans l’app

Après génération, l’app affiche le PDF dans un viewer intégré avec au minimum : retour, aperçu lisible, partage et téléchargement lorsque permis. Le document doit rester utilisable sur mobile et imprimable au format approprié.

## Cohérence financière

Toutes les données financières du reçu proviennent du backend et du ledger de référence. Le client mobile ne recalcule pas les montants officiels et ne fabrique pas localement une version divergente du reçu.

Cette exigence complète le cahier des charges `docs/account-statements-documents.md` et doit être prise en compte dans l’implémentation de l’app Client, du backend de génération documentaire et de l’Admin.