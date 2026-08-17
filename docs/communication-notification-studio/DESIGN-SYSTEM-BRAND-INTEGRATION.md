# Design System / Brand — Communication Studio

Toutes les communications utilisent le design system officiel MANSA et un `BrandProfile` versionné. Les familles `Security`, `Transaction`, `Marketing`, `Survey`, `Partner/B2B` et `Incident` partagent les mêmes tokens de marque tout en ayant des règles de hiérarchie adaptées.

Le Studio doit gérer logo, palette, typographie avec fallbacks, hero images, CTA, footer, signatures, réseaux sociaux, variantes de marque et assets CDN versionnés. Chaque asset possède version, alt text, dimensions/ratio attendus, statut, fallback et droits d’usage. Le rendu doit rester lisible si les images sont bloquées.

L’éditeur n’autorise pas HTML/CSS arbitraire qui casse sécurité, responsive ou accessibilité. Les composants contrôlés incluent logo, hero, titre, paragraphe, bouton, grille, offre, QR, disclaimer, réseaux sociaux, footer, bloc légal, séparateur et liens.

Preview obligatoire sur mobile/desktop et clients majeurs, avec contrôle clair/sombre lorsque pertinent. Validation automatique : contraste, alt text, taille CTA, largeur responsive, fallback fonts, domaine des assets, poids images et cohérence du footer.

Les logos, couleurs et signatures de partenaires ne peuvent être utilisés que lorsque le profil partenaire actif l’autorise. Aucun visuel ni texte ne doit présenter MANSA comme banque, émetteur, assureur ou autre statut réglementé si ce statut n’est pas juridiquement vrai.