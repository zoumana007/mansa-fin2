# Remboursements Tontine — décision produit validée

Décision validée par le propriétaire du projet le 12 octobre 2026.
Cette note enregistre une décision d'implémentation ; elle ne remplace pas les
documents officiels et ne signifie pas que les parcours sont déjà développés.

## Deux modes

Mansa Control doit permettre de choisir le mode de remboursement selon le pays
et la politique de tontine : `MANUAL` ou `AUTOMATIC`. Le mode initial est manuel.
Le choix au lancement appartient au propriétaire du projet via les autorisations
internes, pas au créateur d'une tontine via un paramètre client non privilégié.

- Manuel : montant justifié, double approbation indépendante, puis exécution.
- Automatique : calcul et exécution selon une règle explicitement configurée et
  validée. Sans règle valide, aucune exécution automatique n'est autorisée.

## Garanties communes

Les deux modes exigent fonds disponibles, limites applicables, idempotence,
écritures Ledger officielles, piste d'audit et reçu. Aucun solde n'est modifié
directement. Les litiges, restrictions et successions ne sont pas contournés.
Un changement de politique ne modifie pas rétroactivement les conditions déjà
acceptées : versionnement et consentements suivent la gouvernance existante.

## Paramètres non encore définis

La formule automatique n'a pas été validée. Restent à définir les cotisations
restituables, le traitement des frais et taxes, les tours déjà reçus, les montants
déjà remboursés et les obligations résiduelles. Aucune formule par défaut ne doit
être déduite de cette décision ni inventée dans le code.

## État réel

Le paramétrage backend est persisté sous `governancePolicy.refundOperations`.
`GET` et `POST /v1/tontines/:reference/refund-mode` exigent authentification,
MFA et permission conformité, avec contexte pays/environnement explicite.
La lecture des anciennes politiques renvoie le mode manuel. Le POST ne permet
que les groupes DRAFT sans acceptation de conditions ; tout changement après
acceptation nécessite un futur parcours versionné et consenti. Écriture et audit
partagent une transaction sérialisable. Une répétition identique ne crée pas
d'audit supplémentaire. Aucun montant ni aucune formule ne sont acceptés.

Les deux modes renvoient `automaticExecutionEnabled: false` et
`readiness: REFUND_EXECUTION_NOT_IMPLEMENTED`. La sélection est donc persistante,
mais ne doit pas être présentée comme un remboursement opérationnel.

L'écran Mansa Control de sélection du mode est raccordé au shell authentifié,
réservé aux opérateurs conformité avec MFA. Il exige référence de tontine, pays,
environnement, lecture préalable, motif et confirmation. La sauvegarde est relue
depuis le serveur ; une réponse incertaine bloque toute nouvelle mutation jusqu'à
rechargement. Les changements de session ou de contexte invalident les résultats
anciens. Les réponses sont validées avant rendu et l'exécution non disponible reste
explicitement affichée pour les deux modes.

Les tests couvrent le client HTTP et les protections de raccordement ; ils ne
constituent pas une validation interactive navigateur/API/base réels.

Une lecture préalable serveur est disponible via
`GET /v1/tontines/:reference/contributions/:contributionReference/refund-assessment`,
avec MFA, permission conformité et contexte pays/environnement explicite. Elle
vérifie la cotisation confirmée contre la transaction Ledger d'origine, distingue
principal et frais/taxes, signale les tours reçus, litiges, incidents et transactions
`TONTINE_REFUND` référencées sur cette cotisation. La consultation est auditée dans
la même transaction et ne divulgue pas les identifiants des comptes internes.
Cette lecture n'autorise aucun montant (`authorizedRefundAmount: null`), ne calcule
pas les fonds libres de réserves et ne remplace pas le futur rapprochement global.
Elle n'est pas encore raccordée à un écran de décision financière Control.

Le moteur de remboursement Tontine, ses instructions persistantes, le parcours
maker-checker, l'exécution Ledger et les reçus restent à implémenter et tester.
Cette note n'active aucun remboursement et n'effectue aucune opération financière.
