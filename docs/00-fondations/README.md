# Fondations MANSA — règle de lecture de la cartographie produit

> **IMPORTANT — TAXONOMIE PRODUIT MISE À JOUR**
>
> Le fichier historique `01-carte-complete-des-produits-et-modules.md` reste utile comme inventaire fonctionnel, mais sa liste « cinq applications mobiles / trois interfaces web » est `SUPERSEDED_FOR_PRODUCT_TAXONOMY`.

Pour toute décision concernant le nombre de produits, leurs noms, leurs parents ou leurs surfaces, utiliser en priorité :

- `../06-applications/92-cartographie-produit-canonique-mansa-2026.md` ;
- `../06-applications/93-registre-supersession-cartographies-et-surfaces-legacy-mansa.md`.

La structure courante distingue MANSA, MANSA Pro, MANSA Pay, MANSA Hub, MANSA Control, MANSA Services et le site public MANSA. Commerce/Commerçant/Enterprise sont rattachés à MANSA Pro ; Agent est un espace MANSA Pro protégé par `agent.access` ; TPE/SoftPOS/Tap to Pay sont des surfaces/capacités MANSA Pay ; Admin Lite/Admin Web/consoles internes sont des surfaces/workspaces MANSA Control ; les anciens portails sectoriels sont des espaces de MANSA Services.

Les spécifications fonctionnelles historiques ne doivent pas être supprimées : elles sont relues sous leur produit parent courant. Aucun nouveau code ou package ne doit être créé uniquement à cause d’un ancien nom de produit.

## Règle transversale coût / Build-OSS-Buy-Partner

Toute décision d’architecture, de provider, de capability ou de nouveau produit doit aussi être relue avec `../04-exploitation/88-cost-architecture-build-oss-buy-partner-mansa.md`. Ce canon impose TCO réel, hard gates sécurité/conformité/intégrité financière, routing économique contrôlé, préférence on-device/interne/OSS seulement lorsque la qualité le permet, attribution des coûts, budgets/guardrails, abstraction des providers et frontière explicite des rails réglementés.

Cette règle est transverse aux fondations et doit rester cohérente avec FinOps, Security Master Plan, Identity/KYC, AI Provider Engine/Jini, Media, Capability/Configuration Engine, Partner Registry, Architecture Constitution, architecture financière/ledger, observabilité et Global Intelligence. Une optimisation de coût ne peut jamais contourner un hard gate de sécurité, conformité, authenticité officielle, règlement financier, disponibilité critique ou qualité minimale.

À chaque évolution majeure, l’audit doit rechercher les économies cohérentes suivantes sans les forcer : traitement on-device/local, cache/freshness sûr, webhook/event-driven plutôt que polling, batch non urgent, self-hosting sélectif avec TCO complet, suppression de SaaS/ressources inutilisés, réduction des appels IA/KYC/SMS externes évitables, négociation de volume, et choix multi-provider fondé sur coût total attendu plutôt que prix facial.