# Arbitrage terminal des demandes de relevé

## Périmètre

Ce lot clôt le manque identifié dans la [reprise Client](wallet-statement-reconciliation-v1.md) :
un HTTP 409 générique n'autorise toujours pas à supprimer la demande. Une nouvelle
opération explicite obtient une décision persistante du serveur avant de libérer
la clé locale. Aucun écran ni bouton n'est ajouté ; le raccordement visuel reste
soumis à validation. Les sélecteurs UTC et les modèles PDF ne changent pas.

## Contrat propriétaire

`POST /v1/financial-documents/me/wallets/:walletId/statements/abandon`

Même DTO strict que la création : bornes UTC, UUID de demande et option calendaire
éventuelle. MFA, permission `statement.generate.self` et propriété du compte sont
obligatoires. Les réponses sont privées, non mises en cache.

- `CREATED` avec `statement` : la création a gagné. Retour du même snapshot et de
  sa confirmation, sans nouvelle capture, suppression ou modification du relevé.
- `ABANDONED` avec le compte et l'intention exacte : l'abandon a été commis. La clé
  ne peut définitivement plus créer de relevé, même via une ancienne requête réseau.
- Même clé avec une intention différente : conflit, aucune réaffectation.
- Politique calendaire devenue obsolète : l'intention ancienne peut être abandonnée
  sans être recalculée dans un nouveau fuseau.

## Garantie transactionnelle

La table additive `wallet_statement_decisions` est un journal terminal immuable :
référence déterministe existante, propriétaire, compte, empreinte d'intention,
issue et date. Ni numéro de téléphone, token, contenu financier ou clé brute ne
sont ajoutés à ce journal.

Création et abandon réservent la même clé primaire avec insertion conditionnelle
dans leur transaction Repeatable Read. Un conflit de sérialisation relance toute
la transaction via le mécanisme existant et borné. Une réservation `CREATED` et le
snapshot sont commis ensemble ; une erreur métier, SQL ou d'audit annule les deux.
Un conflit générique ou une erreur réseau n'est jamais interprété comme un abandon.

Les gardes SQL interdisent modification/suppression d'une décision, décision pour
un autre propriétaire, `CREATED` sans snapshot correspondant au commit et insertion
d'un nouveau relevé sans décision `CREATED` correspondante. Une clé `ABANDONED` ne
peut donc pas être réactivée. Les anciens snapshots restent lisibles et rejouables,
sans réécriture ni migration de leur contenu. Le chemin historique est consulté
avant création d'une décision, pour ne pas marquer abandonné un relevé existant.

## Flux Client

`abandon()` est explicite, sans exécution en arrière-plan. Son transport applique
les contrôles de destination et le délai documentaire existants. Il valide soit
la preuve d'abandon liée à l'intention, soit la confirmation complète d'un relevé
créé, en réutilisant le parseur strict de création.

Le stockage local n'est retiré qu'après réponse `ABANDONED` validée. Si la réponse
se perd ou si le retrait échoue, la même clé est conservée pour rejouer l'abandon.
Si la création a gagné, la confirmation est sauvegardée et doit être acquittée
comme auparavant. Le verrou partagé exclut restauration, création, reprise,
archivage et abandon simultanés. Il reste local aux instances partageant ce verrou,
pas un verrou multi-processus. L'arbitrage serveur reste la garantie durable.

## Déploiement futur, non exécuté

La migration `20270103000000_arbitrate_wallet_statement_abandonment` n'a été appliquée
qu'à PostgreSQL jetable. Elle exige de drainer les anciennes instances API avant
application : leurs insertions de nouveaux relevés, sans décision, seront refusées
par la nouvelle garde SQL. Appliquer ensuite la migration, déployer le nouveau
client Prisma et l'API compatible, puis réouvrir le trafic après vérification.
Ne pas remettre une ancienne API en écriture contre cette garde. Aucun changement
de rôle, journal Ledger, fournisseur ou environnement de production n'est effectué.

## Vérifications

Tests Client : intention transmise sans surcharge de fuseau, preuve incohérente
refusée, anciennes demandes UTC, échecs HTTP et délai, réponse perdue, échec de
stockage, création gagnante et verrou partagé. Suite Client : 398 tests réussis.

Qualification PostgreSQL/HTTP : abandon/rejeu, refus de création après abandon,
création gagnante récupérée, conflits d'intention, contrôle propriétaire/MFA,
courses création/abandon, décisions immuables, garde SQL contre une création sous
clé abandonnée, absence de modification du Ledger et politique calendaire périmée.
L'historique complet et le diff Prisma sont vérifiés sur des bases jetables.

Résultats : suite API 945 réussis et un test optionnel ignoré ; suite Client 398
réussis ; historique Prisma appliqué deux fois, diff global sans divergence et
parcours PostgreSQL/HTTP réussis ; TypeScript API/Client, validation Prisma,
ESLint ciblé et 16 contrôles racine/sécurité réussis. Aucun test natif ni aperçu
n'est lancé. Les dépendances et compilations de vérification sont retirées après
livraison, sans toucher aux fichiers locaux préexistants.
