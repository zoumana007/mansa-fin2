# MANSA Démo - exigences du bac à sable

## Expérience attendue

- Une connexion à un compte fictif ouvre directement les données et parcours de démonstration. Aucun interrupteur « Explorer en démonstration » ne doit être nécessaire dans ce profil.
- Une mention persistante « DÉMO · Argent fictif » distingue la session et ses reçus. Le compte normal conserve son expérience et ses données.
- La couverture doit inclure Accueil, Virements, Finances, Mansa+ et Services, ainsi que les parcours secondaires : soldes, activité, cartes, bénéficiaires, demandes et QR de test, budget, épargne, tontines, catalogue et suivi. Simuler les réponses des intégrations externes ; ne pas appeler de rails de paiement, de fournisseurs ou de canaux OTP réels.
- Accueil propose « Ajouter de l’argent fictif » sans carte ni banque : montant de test, confirmation et écriture de recharge dans l’historique. Une nouvelle recharge est permise, mais répéter la même requête ne crédite pas deux fois.
- Le même solde fictif alimente les virements, les versements et retraits de coffres, les contributions à des projets et les achats/ventes simulés (bourse et autres classes d’actifs). Les positions de marché évoluent selon un scénario synthétique documenté, sans cotation ni ordre transmis à un courtier. Chaque action confirme le mode simulation.
- Courbes : composant cohérent, périodes lisibles, valeur sélectionnable, progression et unité explicites. Une courbe sans données ne doit ni inventer ni masquer un cours réel sur le compte normal.

## Isolation et transfert fictif entre testeurs

1. Utiliser une API HTTPS de test, sa propre base, ses propres clés et des intégrations simulées. La décision que la session est une démo doit être vérifiée par le serveur ; l’adresse e-mail seule, un paramètre URL ou un bouton local ne suffit pas.
2. Créer deux comptes fictifs distincts dans le même environnement. Initialiser leurs soldes en unités monétaires entières par une opération de crédit fictive traçable, reproductible et non cumulable à chaque connexion.
3. Le serveur de test accepte un transfert uniquement entre portefeuilles de test autorisés. Débit et crédit sont atomiques. Un identifiant de requête unique empêche une double exécution ; un solde fictif insuffisant entraîne un refus sans écriture partielle.
4. Les deux personnes voient la même opération : débit dans l’historique de l’émetteur, crédit dans celui du destinataire après synchronisation, et un reçu marqué « simulation ». Aucun compte réel, bénéficiaire externe, paiement carte, dépôt ou retrait réel accessible.
5. Tests bloquants avant diffusion : transfert dans les deux sens, double clic et retry réseau, insuffisance de solde, contrôle d’accès d’un troisième compte, isolation croisée normal/démo et remise à zéro réservée à l’environnement de test.

La démo statique actuelle et les écrans de simulation embarqués ne constituent pas une implémentation de ce bac à sable multi-utilisateur.
