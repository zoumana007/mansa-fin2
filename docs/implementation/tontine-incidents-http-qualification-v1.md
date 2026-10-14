# Qualification HTTP des incidents Tontine

Les incidents DEATH et INCAPACITY sont exercés sur PostgreSQL temporaire, via les routes NestJS authentifiées existantes. Le groupe partagé utilisé a déjà reçu une distribution réelle dans le scénario de test ; les comptes et sessions sont des fixtures, pas une qualification de l'inscription.

Le parcours vérifie le signalement, la demande de preuve, l'entrée en revue, le refus d'approbation sans preuve vérifiée, le rejet motivé et la clôture. Il vérifie également les refus aux tiers, aux membres sans permission de revue et aux opérateurs sans MFA. Le détail de revue reste `private, no-store`. Une référence documentaire non enregistrée est refusée ; aucun document fictivement confirmé n'est ajouté.

Les membres, les tours et le solde du wallet du créateur doivent rester identiques avant et après ces deux parcours. Aucun paiement de succession, modification de parts ou remplacement automatique n'est exécuté.

Cette qualification ne couvre pas le téléchargement effectif d'un justificatif vers un stockage externe, une approbation avec ce justificatif, une succession réelle ni une livraison de notification par un fournisseur. Les tests unitaires documentaires et de transitions restent complémentaires ; ils ne remplacent pas ces essais externes. L'architecture NestJS/Prisma et les règles métier existantes sont conservées.
