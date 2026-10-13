# Tontine — parcours HTTP réduit après remboursement

Le scénario HTTP existant est complété par une seconde tontine synthétique, en réutilisant les sessions, wallets, KYC et pricing de la fixture. Aucun guard, service métier, Ledger, notification ou trigger n'est remplacé ou désactivé.

## Parcours exercé

1. Deux cotisations de 10 000 sont réellement comptabilisées. Une préparation initiale standard est créée et conservée.
2. Remboursement manuel de 5 000 au second membre : instruction, deux revues indépendantes, consentement unanime des deux membres, preview et règlement HTTP dans le wallet source. Le rejeu garde la même preuve payée.
3. Replan REDUCED_PAYOUT : preview financier, proposition indépendante et deux votes réels. Une préparation avant unanimité est refusée.
4. Nouvelle préparation sur 15 000, liée à l'empreinte du plan ; rejeu sans duplication. Revue fraude prématurée, auto-revue et empreinte substituée sont refusées.
5. Deux nouvelles revues puis exécution par un acteur indépendant ayant la permission dédiée. Sans MFA, avec la seule permission remboursement, avec un montant injecté ou dans un autre pays : refus.
6. Deux POST d'exécution concurrents puis un rejeu : une seule preuve, transaction, notification et pièce financière. Le consentement est consommé en EXECUTED.
7. Le wallet du bénéficiaire reçoit 14 560 ; le remboursement de 5 000 reste dans le wallet de l'autre membre. Les montants historiques du tour restent à 20 000 et l'ancienne préparation demeure strictement inchangée.
8. Ancien chemin standard bloqué, reçu personnel et PDF réel disponibles au bénéficiaire, refus pour l'autre membre et un étranger.

## Corrections réelles révélées par le test

- Le filtre de groupe du service de replan utilisait l'objet de commande complet comme contexte Prisma. Les champs mode/motif/échéance arrivaient dans `where` et provoquaient une erreur 500. Le filtre construit explicitement référence, pays et environnement ; le test unitaire refuse désormais toute clé de commande à cet endroit.
- PrismaPg sérialise les DateTime en UTC sans offset et normalise les résultats en supposant UTC. Un serveur non UTC faisait donc diverger l'échéance JavaScript et l'expiration SQL. PrismaService impose UTC **par connexion**, conserve les options existantes et ne change pas le fuseau du serveur ou de la base. Les contrôles d'expiration restent actifs.

Le cluster jetable est volontairement configuré en Europe/Paris. Le test vérifie que la session Prisma est UTC et que la décision reste effectivement ouverte selon `clock_timestamp()`, pas seulement selon JavaScript. Les erreurs de configuration ne reproduisent pas l'URL contenant des identifiants.

Avant déploiement, auditer les timestamps éventuellement écrits auparavant par des sessions non UTC : ils peuvent nécessiter une réconciliation avec les journaux et snapshots. Ce lot ne déplace ni ne réécrit automatiquement une date historique ou une preuve financière. Les règles de calendrier locales métier restent distinctes du fuseau technique des connexions.

## Validation et limites

Le harness conserve le rejeu complet des migrations et les deux diffs Prisma vides. La compilation de test est incrémentale dans `.pilot-dist`, supprimé après validation ; aucune modification pendant une exécution ne remplace une nouvelle validation finale.

Les données initiales et sessions MFA sont préprovisionnées : inscription, enrôlement MFA et onboarding ne sont pas testés ici. Le bénéficiaire de ce scénario est individuel ; les parts partagées restent couvertes par les tests Ledger/SQL mais pas par ce parcours HTTP. Le remboursement automatique, le mobile, les fournisseurs externes, la succession et les données historiques de production nécessitent leurs propres qualifications.

Aucune migration, aucun déploiement, aucun argent réel, aucun aperçu ou écran utilisateur n'est lancé/modifié. L'avertissement pg déjà observé sur les requêtes parallèles reste distinct et n'est pas masqué.
