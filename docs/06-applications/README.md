# Applications et surfaces MANSA — point d’entrée canonique

> **SOURCE DE VÉRITÉ COURANTE**
>
> Avant de lire ou modifier les anciennes spécifications d’applications, utiliser :
>
> - `92-cartographie-produit-canonique-mansa-2026.md` pour la hiérarchie produit/surface ;
> - `93-registre-supersession-cartographies-et-surfaces-legacy-mansa.md` pour la reclassification des anciennes apps/portails ;
> - les documents canoniques MANSA Control / entitlements / Hub associés pour les règles commerciales et d’administration.

## Cartographie courante

- `MANSA` (`mansa.client`) : produit client ;
- `MANSA Pro` (`mansa.pro`) : produit professionnel, incluant Commerce/Entreprise et l’espace Agent lorsqu’un `agent.access` effectif l’autorise ;
- `MANSA Pay` (`mansa.pay`) : TPE Android, POS paiement, SoftPOS, Tap to Pay, QR et autres capacités d’acceptation autorisées ;
- `MANSA Hub` (`mansa.hub`) : découverte, recherche locale, annuaire, réservation et marketplace locale ;
- `MANSA Control` (`mansa.control`) : administration web + mobile et workspaces internes ;
- `MANSA Services` (`mansa.services`) : portail web unique multi-espace Gouvernement/Institutions/Banques/Écoles/Entreprises/Développeurs/Partenaires ;
- site public `MANSA` (`mansa.public-web`) : surface publique de marque.

## Règle legacy

Les fichiers historiques `43 Application Agent`, `44/75 Application Commerce/Commerçant`, `45/76 TPE`, `46 Admin Lite`, `49 Admin Web`, les anciennes consoles internes et les anciens portails sectoriels restent des **spécifications fonctionnelles utiles**, mais ils ne définissent plus des produits autonomes lorsqu’ils contredisent la cartographie 92.

Le document `70-architecture-globale-finale-cartographie-complete-ecosysteme-mansa.md` est `SUPERSEDED_FOR_PRODUCT_TAXONOMY` : conserver ses briques architecturales utiles, mais ne pas utiliser sa liste historique de vingt applications/portails/consoles comme cartographie produit actuelle.

## Règles de développement

Avant de créer une app, un portail ou une console, vérifier si le besoin est déjà :

1. une surface d’un produit existant ;
2. un workspace interne ;
3. un module métier/backend partagé ;
4. une capacité pilotée par Capability/Entitlement/Pricing plutôt qu’un nouveau produit.

Aucun renommage commercial ne doit modifier les `productId`, IDs métier, contrats API, références ledger, permissions ou analytics historiques.