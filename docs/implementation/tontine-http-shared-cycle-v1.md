# Tontine — cycle HTTP de création et collecte par parts

Le harness PostgreSQL privé inclut maintenant un groupe créé via les routes de
production. Ce scénario complète les distributions standard/réduite et le report ;
il ne remplace ni les tests natifs ni la qualification du versement HTTP aux co-titulaires.

## Préconditions de test

Les comptes, sessions MFA, identifiants Mansa, wallets, KYC approuvés et configuration
de pricing sont synthétiques et préprovisionnés. Les fonds de test sont crédités par
LedgerService réel. Ce n'est pas un parcours d'inscription ni de vérification documentaire.
Il n'y a ni remplacement de guard/service ni désactivation de trigger.

## Parcours exercé

1. Création d'un brouillon via HTTP, rejeu avec la même clé, refus avec des règles
   modifiées. Un étranger ne peut pas lire le groupe.
2. Refus du démarrage prématuré et de l'activation KYC sans conditions acceptées.
   Configuration du pricing de distribution par un opérateur conformité.
3. Invitation par identifiant, refus d'acceptation par un étranger, acceptation par
   le destinataire, acceptation des conditions et activation des deux adhésions.
4. Proposition d'une part partagée 75/25. Une somme différente de 100 % est refusée.
   Le rejeu retrouve la même part et une clé réutilisée avec 50/50 est refusée.
   Le démarrage reste impossible avant les consentements requis.
5. Deux parts individuelles supplémentaires pour le créateur. Trois parts actives
   pour deux membres : une part correspond à un tour, pas un membre à un tour.
6. Ordre initial défini par les références des trois parts, partagé en premier,
   et deux votes unanimes. Démarrage refusé avant unanimité ; activation réelle
   crée trois tours et six obligations. Un second démarrage ne duplique rien.
7. Chaque tour attend 30 000 de principal. Les obligations agrégées sont 27 500
   pour le créateur (deux parts + 75 %) et 2 500 pour le co-titulaire (25 %).
   Dates, grâce de 30 minutes, bénéficiaire-part et snapshot 75/25 sont conservés.
8. Quote, initiation et règlement HTTP des deux cotisations du premier tour.
   Les frais configurés sont 400 et la taxe 40 par cotisation : totaux 27 940 et
   2 940. Le principal affecté à la collection est exactement 30 000.
9. Rejeux d'initiation/règlement sans double paiement, refus d'une autre clé,
   une transaction Ledger et un document financier par cotisation.
   Un étranger ne peut pas demander le quote personnel.
10. Le rapprochement HTTP du tour confirme les preuves. Le snapshot bénéficiaire
    reste inchangé et la collection possède le principal attendu.
11. Le tour est réellement futur : préparer sa distribution est refusé. Aucun
    dossier de payout ni débit de collection n'est fabriqué pour faire passer le test.

## Preuves et limites

Exécution via `RUN_PRISMA_HISTORY_POSTGRES_TEST=1` et
`tests/prisma-history-postgres.test.mjs` : déploiement de toute la chaîne de migrations,
redéploiement, deux diffs Prisma vides, Prisma/Ledger et scénarios HTTP réels.
Les mutations du groupe, des membres, des parts, du vote, du calendrier et des
cotisations passent par HTTP ; les lectures Prisma servent aux assertions persistantes.

L'horloge et les échéances ne sont pas modifiées pour forcer un versement anticipé.
Le payout aux co-titulaires à échéance dispose désormais d'un [scénario HTTP distinct](tontine-http-shared-payout-v1.md),
avec un autre groupe synthétique déjà arrivé à terme. Il ne transforme pas le
présent calendrier futur en cycle complet accéléré.
Le règlement concurrent des cotisations n'est pas revendiqué par ces rejeux séquentiels.
Le worker automatique, la succession, le remplacement, les rails externes, les
interactions Client/Control et la clôture complète restent des qualifications distinctes.

Aucun écran, cahier des charges officiel, migration utilisateur, aperçu, déploiement
ou argent réel modifié. Dépendances et compilations de test sont supprimées après validation.
