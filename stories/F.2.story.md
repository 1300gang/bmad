# Story F.2 - Scanner la feuille : QR codes, redressement, détourage

**Epic:** F - Phase 2 « Créer ses maux »  
**Priority:** P0 (Bloquant)  
**Estimate:** 8 hours

## User Story
En tant que joueur, je veux photographier ma feuille dessinée et retrouver chaque dessin proprement détouré, prêt à jouer, sans réglage compliqué.

## Acceptance Criteria
- [x] AC1: **📷 Scanner une feuille** ouvre l'appareil photo ou la photothèque du téléphone (pas de caméra en direct : une photo)
- [x] AC2: Les **QR codes** sont trouvés quelle que soit l'orientation de la photo ; il en faut au moins 3. Sinon, un message dit quoi faire (feuille entière, à plat, bien éclairée)
- [x] AC3: La feuille est **redressée** (perspective corrigée) et chaque carte est découpée d'après la mise en page (F.1)
- [x] AC4: **Détourage** de chaque carte : éclairage égalisé, encre gardée (traits sombres et couleurs, même claires), **blanc relié au bord retiré**, **blancs fermés gardés** (l'intérieur du corps), poussières retirées, recadrage au plus près
- [x] AC5: Les cartes vides sont ignorées
- [x] AC6: **Revue** : chaque dessin trouvé est montré détouré (sur damier), avec son groupe. On peut l'écarter. Toucher un dessin l'agrandit ; toucher un **blanc fermé** l'enlève (entre deux traits), avec « Annuler »
- [x] AC7: **Ajouter au bestiaire** : un mal par dessin gardé, archétype et appendice de départ selon le groupe (fourmi : pattes ; scarabée : pattes ; mouche : ailes), nom provisoire (« Fourmi 1 »…), **en jeu** par défaut
- [x] AC8: Rien ne quitte l'appareil : la photo est traitée dans le navigateur et n'est pas gardée

## Tasks
- [x] `src/sheet/scan.js` : chargement de la photo (réduite à 2400 px), recherche des QR codes par quarts d'image (jsQR, chargé à la demande), homographie par moindres carrés sur les coins des QR codes, échantillonnage bilinéaire des cartes
- [x] `src/sheet/cutout.js` : détourage d'une carte (fond du papier, masque d'encre, remplissage depuis les bords, composantes, recadrage, PNG) et retrait d'un blanc fermé
- [x] Vue `#menu-scan` : progression, erreurs, revue, retouche, ajout au bestiaire
- [x] Banc d'essai : photo de synthèse (feuille dessinée, déformée en perspective, éclairage inégal, bruit) pour tester sans imprimante

## Dev Notes
- jsQR ne trouve qu'un code par appel : on cherche dans chaque quart de la photo (avec recouvrement), puis à demi-résolution si besoin. Le contenu du code dit quel coin il est : l'orientation de la photo n'a pas d'importance.
- Homographie feuille (mm) → photo (px) par DLT normalisée sur les 4 coins de chaque code trouvé (12 à 16 points).
- Carte échantillonnée à 6 px/mm, en retrait de 2,5 mm du cadre imprimé (le cadre ne fait pas partie du dessin).
- Encre : `assombrissement > 0,2` ou `couleur > 0,16` après division par le fond du papier ; bord adouci d'un pixel.
- La taille réelle du dessin (mm) est gardée dans `source.mm` pour la future « taille venue du papier ».

### Réalisé
- **`scan.js`** : photo réduite à 2400 px, QR codes cherchés par quarts recouvrants puis à demi-résolution (`jsQR@1.4.0` à la demande), homographie DLT normalisée (Hartley) sur les coins des codes, cartes échantillonnées à 6 px/mm en retrait de 2,5 mm. Erreurs `ScanError` avec un message pour le joueur.
- **`cutout.js`** : fond du papier par blocs (85e centile, blocs couverts d'encre remplacés par leurs voisins), égalisation et balance des blancs, encre = sombre ou colorée, vote 3×3, mur d'encre épaissi d'un pixel, remplissage depuis les bords, liseré retiré, poussières, recadrage. `removeEnclosedWhite` / `undoCutout` pour la retouche.
- **Vue `#menu-scan`** : progression, revue (damier, Gardé / Écarté), retouche en plein écran (au niveau du `body` : un `backdrop-filter` du panneau piégeait la position fixe), ajout au bestiaire (« Fourmi 1 »…, en jeu).
- **Banc d'essai** : `.claude/test-harness/synth-sheet.js` (`SYNTH()` : photo de synthèse en perspective, éclairage inégal, dominante chaude, bruit ; `SCAN_BLOB(blob)`).
- Vérifié : photo de synthèse → 6 dessins sur 6 + 2 cartes vides ignorées ; feuille dessinée par le joueur (`assets/maux/pdf2png.png`, traits noirs épais) → 8 sur 8, intérieurs des formes fermées gardés en blanc (cœur, visage, carré, boucles des mouches), gribouillis ouvert détouré au trait, trait qui sort du cadre coupé au bord de la carte.
- Corrigé : liseré clair dans un scarabée violet (centile du fond 0,75 → 0,85, validité des blocs 0,82 → 0,88).

## References
- [Feuille de route — § 3](../docs/roadmap.md#3-numérisation-papier--la-feuille-de-cartes-phase-2)
- jsQR : https://github.com/cozmo/jsQR

## Definition of Done
- [x] Photo de synthèse (banc d'essai) : 8 cartes sur 8 retrouvées, dessins détourés
- [ ] Vraie feuille imprimée, photographiée au téléphone, scannée de bout en bout
- [ ] Testé sur appareil
