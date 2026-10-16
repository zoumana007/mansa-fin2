# Tontine — trois bénéficiaires et montants indivisibles

## Qualification ajoutée

Le scénario HTTP de distribution partagée est paramétré pour réutiliser les mêmes
contrôles et services, sans dupliquer la chaîne paiement/revues/reçus. Son cas
historique à deux titulaires 75/25 reste exécuté avec les mêmes montants.

Un groupe synthétique distinct, déjà à échéance, possède trois titulaires 50/30/20.
Les cotisations de 5 000, 3 000 et 2 000 sont préparées/réglées par HTTP, avec le
pricing configuré et les véritables écritures Ledger dans PostgreSQL temporaire.
Après frais de distribution 400 et taxe 40 de la fixture, le net 9 560 est réparti
en 4 780, 2 868 et 1 912. Ces tarifs sont des données de test, pas des tarifs Mansa
codés dans le produit.

Le troisième bénéficiaire possède compte, wallet et KYC synthétiques. Sa suspension
KYC après les deux revues bloque l'ensemble du versement : collecte conservée et
aucune transaction de distribution. Son éligibilité de fixture est rétablie avant
deux commandes concurrentes et un rejeu : un paiement unique, trois justificatifs
et trois notifications. Chaque titulaire obtient son montant dans un reçu privé
et télécharge un véritable PDF. Les soldes vérifient séparément financement de
test, débit de cotisation/frais et crédit du tour ; le snapshot des parts est
conservé. Le tiers reste exclu des reçus.

## Montants non divisibles

Une autre fixture à trois titulaires 33,33/33,33/33,34 collecte 10 000 par HTTP.
Le net 9 560 ne peut pas respecter exactement ces pourcentages en unités mineures.
La préparation puis l'exécution sont refusées : aucune distribution persistée,
collecte toujours à 10 000 et Ledger global inchangé après les refus.

Ce comportement conserve la protection explicite du moteur existant. Il ne
qualifie pas une méthode d'arrondi et ne répartit pas silencieusement un reliquat.
Une règle d'attribution des unités restantes, de départage et de présentation aux
membres doit être validée avant d'implémenter les cas indivisibles. Les reçus ne
sont pas assouplis pour accepter un paiement ne correspondant pas à cette règle.

## Limites

Les groupes, parts et échéances initiales sont des fixtures ; création/activation,
succession, rails partenaires et interactions natives ne sont pas certifiés par
ce scénario. Les heures/dates persistantes ne sont pas modifiées pour forcer un
versement. Aucun écran, règle financière, document officiel ou migration n'est
modifié ; aucun simulateur ou transfert réel n'est lancé.
> Mise à jour du 16 octobre 2026 : après validation utilisateur, le refus historique
> des distributions indivisibles est remplacé, pour les nouvelles preuves version 2,
> par la règle des [plus grands restes](tontine-payout-rounding-v1.md).
