# Tontine Client — revalidation des confirmations financières

## Écart corrigé

L'écran de cotisation utilisait le statut du groupe transmis à l'ouverture du
détail ; l'écran de distribution conservait sa préparation approuvée sans la
relire avant confirmation. Les contrôles serveur restaient obligatoires, mais le
Client pouvait encore proposer une action sur des informations anciennes.

## Parcours conservés

Le Client relit en parallèle le groupe et les cotisations personnelles, puis
demande un devis uniquement si la cotisation et le groupe l'autorisent. Il vérifie
la référence, le wallet, la devise, l'échéance, la base et le total exact des frais
et taxes avec des entiers, sans conversion monétaire flottante.

La préparation relit ce contexte avant soumission et refuse un devis modifié.
La clé d'idempotence reste celle de l'écran. La préparation persistée est relue
et affichée avant une confirmation distincte du débit : elle ne devient pas un
paiement. Avant débit, le statut ACTIVE, les montants, le wallet initial et
l'échéance sont recontrôlés. Une préparation sur un ancien wallet reste réglable
sur ce wallet si elle n'a pas changé ; aucun remplacement implicite n'est fait.

Avant distribution, le groupe et l'historique des préparations sont relus : le
groupe doit rester ACTIVE et la préparation APPROVED avec les mêmes montants,
bénéficiaires et pourcentages. Un changement d'ordre d'affichage des bénéficiaires
ne modifie pas la répartition. Les confirmations vérifient référence, statut,
horodatage et preuve Ledger de distribution ; un résultat incomplet n'est pas
affiché comme un succès. Le serveur reste l'autorité finale transactionnelle,
y compris si l'état change entre ces lectures et la commande.

La portée de navigation Tontine inclut désormais API, jeton et wallet pour ne pas
conserver un détail sélectionné lors d'un changement de contexte. Les boutons de
préparation/confirmation de distribution du détail sont désactivés hors ACTIVE.
Les libellés CANCEL_PENDING et COMPLETING sont traduits. Aucun écran n'est
redessiné, aucune règle de succession, frais ou remboursement n'est ajoutée.

## Qualification

Tests de services : cycle préparation/débit distinct, clé stable, groupe devenu
inactif, changement de devis/wallet/devise, réponses substituées ou dupliquées,
changement de bénéficiaire/répartition/montants, ordre d'affichage seul, panne de
lecture, confirmations incomplètes et exactitude au-delà des entiers JavaScript.
Ces tests utilisent des doubles API ; ils ne constituent pas un parcours natif
interactif ni une nouvelle qualification du backend. Aucun aperçu ni simulateur
n'est lancé pour ce lot.
