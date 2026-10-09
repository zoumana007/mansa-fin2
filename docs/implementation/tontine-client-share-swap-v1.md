# Tontine — permutation consentie de deux tours par parts

## Périmètre

Le parcours mobile existant de rotation et de vote accepte désormais les permutations de deux parts après activation (tontine active ou en pause). Il charge en parallèle le détail, les parts, les décisions et le calendrier authentifiés. La revue React a conduit à réutiliser ce parcours, avec une portée d’action et un montage distincts par mode, plutôt qu’à dupliquer les écrans.

Le créateur sélectionne exactement deux parts actives dont les tours futurs sont intacts. Le récapitulatif montre les positions avant/après et les dates. Chaque membre actif peut approuver, refuser ou s’abstenir ; l’exécution nécessite l’accord unanime prévu par le serveur.

## Garanties

- L’API expose une éligibilité agrégée sans exposer les contributions individuelles.
- Le mobile recharge les données avant proposition et vote ; le serveur conserve ses contrôles autoritatifs au vote final.
- Les tours ouverts, déjà engagés, payés ou sans répartition conservée sont exclus.
- Les bénéficiaires et leurs allocations sont échangés ensemble ; dates, montants et obligations de cotisation restent inchangés.
- Une proposition expirée ne bloque plus une nouvelle proposition.
- La proposition utilise les reprises existantes des transactions sérialisables.
- Aucun fournisseur, migration, mouvement financier ou simulateur supplémentaire n’est introduit.

## Vérification

Les tests couvrent la sélection de deux parts, le filtrage des tours, les états et votes, les références et allocations conservées, les conflits sérialisables, le motif et la preuve d’exécution et la non-exposition des contributions. La suite Tontine comprend 225 tests backend ; les tests Tontine et finance-shell mobile comprennent 72 tests. Les contrôles TypeScript, ESLint, compilation API et exports Android/iOS complètent ces tests.

Ces vérifications ne constituent ni une validation visuelle sur appareil ni un test de concurrence PostgreSQL réelle.

## Motif et preuve d’audit

La nouvelle route exige un motif de 3 à 1 000 caractères, normalisé et conservé dans la proposition. Le mobile le fige au récapitulatif et le montre aux votants. La proposition conserve l’initiateur, la version et l’empreinte des règles ainsi que les positions des tours. L’audit d’exécution conserve cette preuve, les approbateurs, l’horodatage et les bénéficiaires avant/après. Les anciennes décisions sans motif restent exécutables avec leur preuve historique, sans motif fabriqué. Les permutations historiques par membres restent distinctes du parcours par parts. Ce lot ne prétend pas terminer l’ensemble du module Tontine.
