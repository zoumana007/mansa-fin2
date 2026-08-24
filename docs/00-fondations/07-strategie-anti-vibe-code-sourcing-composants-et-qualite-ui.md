# 07 — Stratégie anti-vibe-code, sourcing de composants et qualité UI Mansa

## 1. Objet

Ce document complète le Design System, la bibliothèque de composants, les principes UI/UX et la Motion Library de Mansa. Il définit une règle de production explicite : une interface Mansa ne doit jamais ressembler à un assemblage générique de composants générés sans direction artistique.

L’objectif n’est pas de remplacer les documents existants mais d’encadrer la manière dont les références externes, bibliothèques UI, animations et inspirations sont sélectionnées, adaptées puis intégrées à Mansa.

## 2. Principe fondamental

Mansa ne copie pas une interface externe et n’importe pas un composant externe tel quel dans le produit final.

Le pipeline officiel est :

```text
Source externe ou référence visuelle
→ analyse du pattern
→ adaptation fonctionnelle à Mansa
→ adaptation aux tokens Mansa
→ adaptation accessibilité et performance
→ transformation en composant Mansa
→ validation dans la bibliothèque officielle
→ réutilisation contrôlée
```

Tout composant final doit donc appartenir visuellement et fonctionnellement à Mansa.

## 3. Sources autorisées comme références

Les équipes peuvent utiliser comme sources d’inspiration, de prototypage ou de patterns :

- Uiverse.io ;
- React Bits ;
- Kokonut UI ;
- Aceternity UI ;
- Magic UI ;
- 21st.dev ;
- Cult UI ;
- shadcn/ui et Radix pour les patterns web structurants ;
- Anime.js ;
- Motion / Framer Motion ;
- GSAP ;
- Rive ;
- Lottie ;
- Three.js lorsque la 3D est réellement utile ;
- Figma pour la conception, les variantes, les prototypes et le handoff ;
- Storybook ou équivalent pour documenter et tester les composants réutilisables.

Cette liste est évolutive. Une source externe n’est jamais une autorité de design supérieure au Design System Mansa.

## 4. Règle web versus mobile

Mansa Client étant une application mobile React Native, un composant web trouvé sur Uiverse, React Bits, Aceternity, Magic UI, shadcn ou une autre bibliothèque web ne doit pas être collé tel quel dans l’application mobile.

Il doit être traité comme une référence de comportement ou de direction visuelle, puis réimplémenté avec les primitives et bibliothèques compatibles React Native.

Exemples de choses transférables :

- hiérarchie visuelle ;
- composition ;
- profondeur ;
- mouvement ;
- gestuelle ;
- états ;
- transitions ;
- rythme ;
- logique d’apparition ;
- micro-interaction ;
- feedback tactile.

Les détails techniques CSS, DOM ou navigateur ne sont pas une spécification mobile.

## 5. Règle anti-interface générique

Il est interdit de produire un écran uniquement avec :

- une suite de rectangles identiques ;
- des cartes répétées sans hiérarchie ;
- des gradients aléatoires ;
- des ombres excessives ;
- des icônes incohérentes ;
- une animation différente par composant ;
- une navigation inventée écran par écran ;
- une typographie sans échelle ;
- des rayons arbitraires ;
- des couleurs non tokenisées ;
- un glassmorphism appliqué partout sans justification.

Un écran doit avoir une composition intentionnelle, un point focal clair, une hiérarchie, un rythme et une logique d’interaction cohérente.

## 6. Règle d’autorité des patterns Mansa

Lorsqu’un pattern Mansa existe déjà, il doit être réutilisé avant toute création libre.

Ordre de priorité :

1. composant Mansa officiel ;
2. variante Mansa existante ;
3. pattern Mansa documenté ;
4. adaptation contrôlée d’une référence externe ;
5. nouveau composant proposé au Design System.

Une nouvelle solution ne doit pas être créée uniquement parce qu’elle paraît visuellement différente.

## 7. Catalogue de patterns approuvés

La bibliothèque Mansa doit maintenir des patterns complets, et pas seulement des composants atomiques.

Exemples :

- header flottant avec recherche ;
- grand titre qui devient titre compact sticky au scroll ;
- bouton ou badge flottant conservé pendant le scroll ;
- carrousel de filtres ou catégories avec texte partiellement visible à droite ;
- bannière swipable avec aperçu de la suivante et pagination ;
- bottom sheet avec arrière-plan flouté ou atténué ;
- bottom sheet pilotée par geste ;
- liste partenaire infinie ou progressive ;
- catalogue de marques ;
- fiche partenaire ;
- instructions numérotées 1, 2, 3, 4 ;
- CTA contextuel ;
- page avec hero immersif ;
- état vide ;
- skeleton ;
- sticky CTA ;
- barre inférieure flottante ;
- graphiques interactifs ;
- carte du monde analytique ;
- grille de widgets personnalisables ;
- cartes dynamiques de produits ;
- page sécurité ;
- page analyse financière ;
- transition grand titre vers app bar compacte.

Chaque pattern doit préciser ses états, variantes, animations, contraintes d’accessibilité et comportement en réseau faible.

## 8. Motion cohérente

Les animations doivent utiliser la Motion Library Mansa et ses tokens de durée, easing, échelle et déplacement.

Les animations ne doivent pas être inventées indépendamment sur chaque écran.

Les références Anime.js, Motion, GSAP, Rive ou Lottie peuvent servir à construire un effet, mais le résultat doit respecter :

- les tokens Mansa ;
- la réduction des mouvements ;
- les appareils faibles ;
- la consommation énergétique ;
- la stabilité à 60 fps lorsque possible ;
- la lisibilité des statuts financiers.

## 9. Micro-interactions obligatoires

Les composants interactifs doivent prévoir au minimum les états pertinents :

- repos ;
- pressé ;
- sélectionné ;
- désactivé ;
- chargement ;
- succès ;
- erreur ;
- hors ligne lorsque pertinent.

Sur mobile, les retours haptiques peuvent être utilisés pour les actions importantes, les confirmations, le scan, le NFC, les changements d’état et certaines récompenses.

## 10. Glass, blur et profondeur

Le glassmorphism est autorisé comme langage de profondeur, notamment pour :

- barres flottantes ;
- menus ;
- overlays ;
- bottom sheets ;
- contrôles superposés à un hero ;
- cartes spéciales ;
- zones premium.

Il ne doit pas être utilisé uniformément sur toutes les surfaces.

Les niveaux de blur, opacité, bordure, ombre et contraste doivent être tokenisés.

## 11. Navigation et scroll dynamiques

Les pages peuvent évoluer pendant le scroll.

Patterns autorisés :

- grand titre qui se réduit ;
- titre compact qui apparaît dans la barre supérieure ;
- bouton retour qui reste visible ;
- compteur, solde ou badge contextuel sticky ;
- recherche qui se compacte ;
- catégories horizontales qui restent accessibles ;
- barre d’actions qui apparaît lorsque le contenu principal disparaît ;
- bottom navigation flottante ;
- hero qui se réduit progressivement.

Les transitions doivent être continues et non brutales.

## 12. Carrousels et contenu horizontal

Un carrousel Mansa peut volontairement laisser apparaître une partie de la carte, du texte, du filtre ou du partenaire suivant afin d’indiquer qu’un balayage horizontal est possible.

Exemples :

- « Rien que pour vous » ;
- « À la une » ;
- catégories partenaires ;
- offres ;
- marques ;
- produits ;
- destinations ;
- widgets ;
- recommandations.

Le scroll doit être fluide, avec snap lorsque pertinent, conservation de position et accessibilité correcte.

## 13. Partenaires et offres administrables

Une carte partenaire n’est jamais uniquement décorative.

Depuis l’administration, Mansa doit pouvoir configurer pour chaque partenaire ou offre :

- nom ;
- logo ;
- images ;
- couleurs autorisées ;
- catégorie ;
- sous-catégorie ;
- pays ;
- disponibilité ;
- date de début ;
- date de fin ;
- description ;
- récompense ;
- points ou Miles ;
- taux ;
- plafond ;
- conditions ;
- critères d’éligibilité ;
- moyen de paiement requis ;
- exigence de paiement avec une carte Mansa ;
- délai après clic ou activation ;
- instructions ordonnées ;
- CTA ;
- destination du CTA ;
- parcours interne ;
- navigateur externe ;
- deep link ;
- code promo ;
- cashback ;
- achat ;
- réservation ;
- activation ;
- redirection partenaire ;
- mentions légales.

## 14. Instructions numérotées

Les fiches partenaires peuvent afficher des instructions étape par étape sous forme de puces ou cercles numérotés.

Exemple conceptuel :

```text
1 — Ouvrir l’offre depuis Mansa
2 — Effectuer l’achat dans le délai autorisé
3 — Payer avec la carte Mansa éligible
4 — Recevoir la récompense après validation
```

Le nombre d’étapes, leur ordre, leur texte, leur icône éventuelle et leurs conditions doivent être administrables.

## 15. Attribution des récompenses

Lorsqu’une offre exige que le paiement soit réalisé avec une carte Mansa, la récompense ne doit pas être accordée sur la seule base d’un clic ou d’une redirection.

Le backend doit vérifier les éléments nécessaires, par exemple :

- activation ou clic d’origine ;
- partenaire ;
- période d’éligibilité ;
- transaction correspondante ;
- carte Mansa éligible ;
- montant minimum ;
- devise ;
- statut définitif du paiement ;
- absence d’annulation ou remboursement selon les règles ;
- plafond de récompense ;
- règles anti-fraude.

## 16. Pages riches et non plates

Les grands univers Mansa doivent être conçus comme des mini-produits et non comme une simple grille d’icônes.

Une page peut combiner :

- hero ;
- solde ;
- raccourcis ;
- bannière ;
- carrousel ;
- catégories ;
- widgets ;
- partenaires ;
- recommandations ;
- contenus éditoriaux ;
- graphiques ;
- historique ;
- états vides ;
- FAQ ;
- support ;
- CTA contextuels.

Les sections doivent avoir des rythmes et compositions variés tout en respectant le Design System.

## 17. Figma comme référence visuelle

Les écrans complexes ou nouveaux patterns doivent idéalement être validés dans Figma avant implémentation complète.

Figma doit contenir :

- composants ;
- variantes ;
- états ;
- prototypes ;
- transitions ;
- tokens ;
- grilles ;
- règles responsive ;
- cas d’erreur ;
- cas vide ;
- chargement ;
- dark mode ;
- accessibilité ;
- annotations de comportement.

## 18. Storybook ou catalogue interactif

Les composants réutilisables doivent être visualisables dans un catalogue interactif lorsque techniquement pertinent.

Ce catalogue doit montrer :

- toutes les variantes ;
- tailles ;
- thèmes ;
- états ;
- animations ;
- textes courts et longs ;
- langues ;
- erreurs ;
- loading ;
- disabled ;
- accessibilité ;
- mode clair et sombre.

## 19. Contrôle qualité anti-vibe-code

Avant validation d’un écran, vérifier :

- respecte-t-il les tokens Mansa ?
- utilise-t-il les composants officiels ?
- les espacements sont-ils cohérents ?
- la hiérarchie est-elle claire ?
- le design ressemble-t-il à Mansa et non à un template ?
- les animations ont-elles une fonction ?
- le scroll possède-t-il une logique ?
- les états vides, erreur et chargement existent-ils ?
- le composant reste-t-il correct en texte long ?
- le rendu reste-t-il correct sur petit Android ?
- le rendu est-il accessible ?
- la performance reste-t-elle acceptable ?
- les informations financières restent-elles lisibles ?
- les partenaires sont-ils configurables plutôt que codés en dur ?

Un écran qui échoue sur ces points doit être corrigé avant d’être considéré comme terminé.

## 20. Tests visuels

Le système doit prévoir progressivement :

- snapshots visuels ;
- comparaison de régression ;
- tests multi-tailles ;
- tests dark/light ;
- tests texte agrandi ;
- tests réduction des mouvements ;
- tests appareils faibles ;
- tests réseau lent ;
- tests de composants isolés ;
- revue humaine des écrans critiques.

## 21. Gouvernance

L’ajout d’une nouvelle dépendance UI ou animation doit répondre à au moins un besoin réel :

- interaction difficile à reproduire proprement ;
- forte amélioration de qualité ;
- gain de maintenance ;
- accessibilité ;
- performance ;
- besoin de motion ou 3D spécifique.

Il faut éviter d’installer plusieurs bibliothèques offrant exactement la même fonction.

Les dépendances externes doivent être évaluées sur :

- licence ;
- maintenance ;
- sécurité ;
- poids ;
- compatibilité ;
- support React Native ou web selon la cible ;
- accessibilité ;
- capacité de retrait futur.

## 22. Règle finale

La qualité visuelle de Mansa ne doit pas dépendre de la créativité ponctuelle d’un développeur ou d’un générateur.

Elle doit provenir d’un système reproductible :

```text
Brand Mansa
+ Design System
+ bibliothèque de composants
+ Motion Library
+ patterns UX approuvés
+ références externes adaptées
+ Figma
+ catalogue interactif
+ tests visuels
+ revue qualité
= expérience Mansa cohérente et premium
```
