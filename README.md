# Mansa Fin

Documentation officielle et code de l’écosystème Mansa.

## Source de vérité produit — lecture obligatoire

Avant toute création ou modification d’application, portail, console ou module, utiliser en priorité :

- [92 — Cartographie produit canonique MANSA 2026](docs/06-applications/92-cartographie-produit-canonique-mansa-2026.md)
- [93 — Registre de supersession des cartographies et surfaces legacy](docs/06-applications/93-registre-supersession-cartographies-et-surfaces-legacy-mansa.md)
- [94 — Services publics, identité MANSA, accueil dynamique et routing PI-SPI](docs/06-applications/94-services-publics-identite-mansa-paiement-routing-pispi-canonique.md)

Ces documents prévalent sur les anciennes listes qui présentent encore Application Agent, Application Commerce, Application TPE, Admin Lite, Portail Admin Web ou plusieurs portails sectoriels comme produits autonomes. Les anciennes spécifications restent exploitables pour leurs exigences fonctionnelles, mais leur hiérarchie produit est `SUPERSEDED` lorsqu’elle contredit la cartographie 92.

Structure produit courante : **MANSA**, **MANSA Pro** avec espace Agent, **MANSA Pay**, **MANSA Hub**, **MANSA Control**, **MANSA Services**, plus le **site public MANSA**.

Navigation principale canonique de l’application client MANSA : **Accueil**, **Virements**, **Finances**, **Crédit**, **MANSA+**, **Services**. Un partenaire, fournisseur, organisme public, contenu ou rail de paiement ne crée pas un nouvel espace principal.

Le PI-SPI/BCEAO est traité comme rail/infrastructure sous-jacente selon accès réglementaire et contractuel réel ; il n’est pas un bouton principal par défaut. Aucun document ne doit prétendre que MANSA est participante directe sans preuve.

## Documentation

- [00 — Fondations](docs/00-fondations/)
  - [Identité visuelle et motion design](docs/00-fondations/identite-visuelle-et-motion-design.md)
- [01 — Gouvernance et sécurité](docs/01-gouvernance-securite/)
- [02 — Architecture financière](docs/02-architecture-financiere/)
- [03 — Plateforme transverse](docs/03-plateforme-transverse/)
- [04 — Exploitation](docs/04-exploitation/)

Les prochains chapitres doivent être ajoutés directement dans le dossier thématique correspondant, et non à la racine du dépôt.
