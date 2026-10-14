# Tontine — qualification du remboursement automatique

Le scénario réutilise le groupe créé, accepté, activé et collecté via HTTP dans
[le cycle partagé](tontine-http-shared-cycle-v1.md). La politique AUTOMATIC et son
opt-in d'exécution sont configurés **via HTTP avant acceptation des conditions**.
Le worker normal de l'application demeure désactivé par l'environnement du harness.

Des instances du `TontineRefundProcessor` existant sont invoquées explicitement
avec ConfigService local au test, PrismaService et le service de règlement réels.
Cela teste le corps du job et ses accès réels, pas le déclenchement minute du cron
ni un déploiement multi-serveurs. Aucun rôle/service/trigger n'est remplacé.

## Preuves exercées

- Quote automatique sur une cotisation HTTP confirmée de 2 500 de principal.
  Les frais et taxes originaux ne sont pas inclus dans le remboursement.
- Changement de mode après acceptation refusé ; aucune politique rétroactive imposée.
- Préparation avec formule existante, sans montant client. Montant injecté refusé,
  clé identique rejouée sans duplication, deuxième instruction de principal refusée.
- Aucun paiement avant approbation des deux revues et consentement unanime.
- Aucun paiement lorsque la porte de déploiement est désactivée, l'acteur absent
  ou mal formé. Un acteur sans permission et un opérateur révoqué ne paient pas.
- Les échecs d'autorisation produisent un seul avis de revue pour cette instruction,
  sans considérer cet avis comme preuve d'un paiement réussi ou échoué.
- Après rétablissement des droits de l'opérateur dédié, deux processors simultanés
  produisent un seul règlement PAID et une seule transaction de paiement référencée.
  Un nouveau passage du job ne rembourse pas à nouveau.
- Collection de 30 000 → 27 500 ; wallet source crédité exactement de 2 500.
  La cotisation d'origine est comparée intégralement et reste inchangée.
- Reçu personnel privé/no-store, rejeu du reçu sans nouvelle référence, PDF réel.
  Le créateur non bénéficiaire ne peut pas consulter ce reçu.

## Limites maintenues

Identité, wallets, sessions MFA et configuration financière sont synthétiques.
Il n'y a ni vrai fournisseur ni argent réel. Le test ne qualifie pas les autres
formules, les fonds historiques déjà remboursés, les successions, litiges, membres
ayant reçu un tour, toutes les pannes de process, tous les batches/cursors, ni les
interactions natives ou visuelles Control. Les tests unitaires correspondants
restent complémentaires, pas une certification de ces parcours de bout en bout.

L'activation de production n'est pas effectuée : elle exige encore politique
acceptée, opérateur explicitement autorisé, environnement approuvé et qualification
d'exploitation. La formule validée n'est pas changée et aucune nouvelle règle de
remboursement n'est inventée par ce lot. Dépendances/compilations de test nettoyées ensuite.
