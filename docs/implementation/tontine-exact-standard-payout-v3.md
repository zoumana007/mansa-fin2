# Tontine — distribution standard exacte sous verrou

## Portée

Les nouvelles préparations utilisent le snapshot v3 uniquement si le journal
GENERAL est actif et autorise déjà les écritures fractionnaires. Aucun journal
partagé n'est activé par ce lot. Les versions historiques restent lisibles et
le parcours sans activation conserve son refus de répartir avec arrondi.

Chaque droit contractuel est calculé en entier rationnel puis encodé avec
`amount` et `fractionalAtoms` (dix-millièmes de l'unité mineure). Un droit de
0,5 n'est ni supprimé ni attribué à un autre membre. Les frais et taxes existants
ne sont pas recalculés selon une nouvelle politique.

## Preuves et sécurité

- Préparation, deux approbations indépendantes et exécution conservent leurs
  contrôles d'identité, de contexte, d'éligibilité et de concurrence.
- Le posting interne utilise la précision Ledger v2 ; le DTO public n'est pas élargi.
- PostgreSQL vérifie les droits, les bénéficiaires et le multiensemble exact des
  écritures avant d'autoriser le statut PAID. Un simple identifiant de transaction
  ne constitue pas une preuve de versement.
- Le rejeu et la lecture du reçu v3 vérifient aussi cette preuve comptable.
- Les reçus privés et leur PDF portent la fraction exacte ; les anciens reçus
  gardent leur contrat. Le modèle visuel existant est conservé.

## Qualification

Le cluster PostgreSQL jetable déploie deux fois l'historique, vérifie le diff
Prisma et exerce le parcours HTTP authentifié à trois bénéficiaires : préparation,
double approbation, désactivation temporaire du journal et refus sans débit,
preuve étrangère refusée, contrôle KYC, exécutions concurrentes, rejeu, soldes
exacts, reçu privé et PDF. Exemple vérifié : net 9 560, droits 33,33 / 33,33 /
33,34 %, crédits 3 186,348 / 3 186,348 / 3 187,304, sans perte.

Les tests unitaires couvrent également deux droits de 0,5, les preuves falsifiées,
les montants supérieurs à la précision Number et le formatage XOF/EUR/KWD.
Un PDF de contrôle a été rendu et inspecté visuellement, sans lancer l'application.

Résultats de ce lot : 906 tests API réussis, un test optionnel ignoré ; 16
contrôles racine réussis ; qualification PostgreSQL/historique/HTTP réussie ;
TypeScript pilote, build NestJS, ESLint et diff vérifiés. Les suites mobiles et
Control ne sont pas relancées pour ce lot exclusivement backend.

## Limites conservées

Mise à jour suivante : le [versement réduit exact](tontine-exact-reduced-payout-v3.md)
dispose désormais de son raccordement sous verrou et de sa qualification propre.
Les restrictions ci-dessous décrivent l'état initial de ce lot standard.

Les distributions réduites fractionnaires restent explicitement refusées : leur
chaîne de remboursement et de preuve nécessite sa qualification propre. L'affichage
mobile/Control et les exports doivent être adaptés avant toute activation partagée.
Il faut déployer les migrations avant le code et drainer les anciennes instances.
Aucune migration de la base utilisateur, activation production ou intégration
partenaire réelle n'est effectuée. Ce lot ne termine pas toute la Tontine.
