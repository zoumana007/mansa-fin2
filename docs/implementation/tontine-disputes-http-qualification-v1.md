# Litiges Tontine — qualification HTTP

Le scénario PostgreSQL temporaire réutilise un groupe partagé à distribution déjà payée et ouvre deux nouveaux litiges via les routes authentifiées. Aucun statut de dossier n'est injecté directement dans la base.

Les deux chemins existants sont exercés : triage, demande de preuve, revue, résolution, puis clôture directe ou autorisation d'appel et clôture. Les motifs de résolution/clôture sont obligatoires. La clôture prématurée et la répétition d'une décision finale sont refusées. Deux requêtes concurrentes de résolution doivent produire exactement une réussite et un conflit, avec un audit et une notification de résolution uniques.

Les tests vérifient les permissions, la MFA, l'association des références groupe/dossier, le cache privé, la confidentialité du motif interne dans la notification, son destinataire et sa sensibilité PRIVATE. La file de revue masque le motif et l'identifiant utilisateur ; un pays différent exclut le dossier et son curseur. Les transactions Ledger avec leurs écritures et les tours restent strictement identiques.

Cette revue ne vaut ni compensation financière, ni remboursement, ni clôture de la tontine. Les comptes/sessions sont préprovisionnés dans la fixture ; la livraison push/SMS/mail réelle, le parcours Control en navigateur et la procédure juridique d'appel ne sont pas certifiés ici.
