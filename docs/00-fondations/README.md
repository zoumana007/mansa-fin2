# Fondations MANSA — règle de lecture de la cartographie produit

> **IMPORTANT — TAXONOMIE PRODUIT MISE À JOUR**
>
> Le fichier historique `01-carte-complete-des-produits-et-modules.md` reste utile comme inventaire fonctionnel, mais sa liste « cinq applications mobiles / trois interfaces web » est `SUPERSEDED_FOR_PRODUCT_TAXONOMY`.

Pour toute décision concernant le nombre de produits, leurs noms, leurs parents ou leurs surfaces, utiliser en priorité :

- `../06-applications/92-cartographie-produit-canonique-mansa-2026.md` ;
- `../06-applications/93-registre-supersession-cartographies-et-surfaces-legacy-mansa.md`.

La structure courante distingue MANSA, MANSA Pro, MANSA Pay, MANSA Hub, MANSA Control, MANSA Services et le site public MANSA. Commerce/Commerçant/Enterprise sont rattachés à MANSA Pro ; Agent est un espace MANSA Pro protégé par `agent.access` ; TPE/SoftPOS/Tap to Pay sont des surfaces/capacités MANSA Pay ; Admin Lite/Admin Web/consoles internes sont des surfaces/workspaces MANSA Control ; les anciens portails sectoriels sont des espaces de MANSA Services.

Les spécifications fonctionnelles historiques ne doivent pas être supprimées : elles sont relues sous leur produit parent courant. Aucun nouveau code ou package ne doit être créé uniquement à cause d’un ancien nom de produit.