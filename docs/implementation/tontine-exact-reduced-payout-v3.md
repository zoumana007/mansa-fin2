# Tontine — versement réduit exact sous verrou

## Périmètre

Suite du [versement standard exact](tontine-exact-standard-payout-v3.md), sans
changement d'architecture, de parcours visuel ou de pourcentages contractuels.
Le devis réduit sélectionne désormais le snapshot interne v3 si GENERAL est
actif et autorise la précision fractionnaire. Sans activation, le calcul entier
historique refuse toujours les droits indivisibles plutôt que de les arrondir.

Les revues et l'exécution recalculent explicitement la version approuvée. Fermer
le verrou bloque un nouveau versement v3 ; cela n'empêche pas le rejeu d'un
versement déjà confirmé ni la lecture de ses reçus privés.

## Conservation financière

Le remboursement initial reste un remboursement du principal effectivement
cotisé, dans son contrat entier existant. Il n'est pas converti en remboursement
fractionnaire. Le montant restant est rapproché du principal déjà remboursé et
du consentement unanime ; seule sa répartition nette conserve les fractions.

Exemple HTTP vérifié : brut initial 20 000 XOF, principal remboursé 5 000,
brut réduit 15 000, frais 400, taxe 40, net 14 560. Des parts de 33,33 % et
66,67 % reçoivent exactement 4 852,848 et 9 707,152 XOF. Aucune fraction n'est
réattribuée ni déduite du solde de son bénéficiaire.

Le dossier initial, le calendrier et les cotisations ne sont pas réécrits.
La préparation réduite et son règlement restent des preuves distinctes. Les
deux revues indépendantes, l'opérateur distinct, le MFA, le KYC courant,
les engagements des autres tours, les CAS et l'idempotence restent exigés.

## Base et preuves

La migration additive `20261230000000_add_exact_reduced_tontine_payouts`
étend les fonctions existantes par substitutions contrôlées : si leur définition
historique ne correspond pas aux marqueurs attendus, la migration échoue.
Les anciens fichiers de migration ne sont pas modifiés.

PostgreSQL vérifie chaque fraction et son droit contractuel, les bénéficiaires,
la somme exacte, la précision Ledger et le multiensemble des écritures en unités
atomiques NUMERIC. Les contraintes différées de consentement exécuté, tour payé
et règlement présent au même commit restent en place. Les anciennes preuves
v1/v2 restent lisibles ; leur précision ne peut pas porter des fractions cachées.

Le service utilise les mêmes vérifications de preuve Ledger et de reçu que le
versement standard v3. Les PDF réutilisent le rendu exact existant ; aucun
nouveau modèle visuel ou numéro fiscal n'est inventé.

## Qualification et limites

Tests unitaires : fractions conservées, droits sous l'unité, grands montants,
encodages invalides, changement du remboursement, rétrogradation de version,
recontrôle du verrou et conservation de l'état en cas de refus.

Le parcours HTTP sur PostgreSQL jetable couvre remboursement réel interne,
consentements, revues, refus sans MFA ou avec mauvais contexte/empreinte, KYC
suspendu, verrou fermé sans débit, exécutions concurrentes, soldes exacts,
rejeu après fermeture du verrou, reçus privés et PDF. L'historique de migrations
est déployé deux fois et rapproché globalement du schéma Prisma.

Résultats du lot : 909 tests API réussis, un test optionnel ignoré ; 47 tests
ciblés relancés avec succès après les derniers ajustements ; 16 contrôles
racine réussis ; qualification PostgreSQL/Prisma/HTTP complète réussie, dont
le refus d'une fraction falsifiée directement en base. TypeScript pilote,
ESLint, formatage ciblé et diff vérifiés. Aucune validation native ou visuelle
Client/Control n'est revendiquée pour ce lot backend.

Aucun journal partagé n'est activé, aucune base utilisateur n'est migrée, aucun
aperçu n'est lancé. L'affichage Client/Control des fractions, les exports et
l'activation opérationnelle restent à qualifier avant ouverture partagée.
Ce lot ne certifie ni les rails partenaires ni toute la Tontine.
