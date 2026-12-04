# Story F.1 - Feuille de cartes à imprimer, 4 QR codes aux coins

**Epic:** F - Phase 2 « Créer ses maux »  
**Priority:** P0 (Bloquant)  
**Estimate:** 3 hours

## User Story
En tant que joueur (ou animateur d'atelier), je veux imprimer une feuille découpée en cartes, rangées par groupes (fourmis, scarabées, mouches), pour y dessiner mes maux à la main avant de la scanner.

## Acceptance Criteria
- [x] AC1: Le bouton **🖨 Imprimer la feuille** du bestiaire ouvre une page imprimable au format **A4 portrait**, avec un bouton « Imprimer » (caché à l'impression)
- [x] AC2: **4 QR codes aux 4 coins**. Chacun contient la version de la mise en page et son coin (`FTD1:A:TL`, `FTD1:A:TR`, `FTD1:A:BL`, `FTD1:A:BR`)
- [x] AC3: Cartes **rangées par groupes**, avec le nom du groupe : **Fourmis** (3 cartes), **Scarabées** (2 cartes, plus grandes), **Mouches** (3 cartes). L'intérieur des cartes est **blanc**, le cadre est fin
- [x] AC4: Consigne lisible en haut : dessiner **le corps, la tête en haut ↑**, un mal par carte, sans dépasser le cadre ; le jeu ajoute les pattes, roues ou ailes
- [x] AC5: Imprimable en **noir et blanc**, sans perte d'information
- [x] AC6: La mise en page est **décrite une seule fois** (`src/sheet/layout.js`, en millimètres) et sert à la fois à dessiner la feuille et à la lire au scan (F.2)

## Tasks
- [x] `src/sheet/layout.js` : mise en page `A` (A4, QR codes, groupes, cartes, archétype de chaque groupe)
- [x] `src/sheet/sheetSvg.js` : feuille en SVG à l'échelle (unités = mm), QR codes dessinés module par module
- [x] `feuille.html` : page à imprimer (`@page { size: A4; margin: 0 }`)
- [x] Générateur de QR codes chargé à la demande depuis le CDN (`qrcode-generator`)

## Dev Notes
- QR codes : version 1, correction M, contenu en mode alphanumérique (majuscules, chiffres, `:`). Symbole de 20 mm, à 8 mm des bords (marge d'impression des imprimantes de bureau), zone blanche autour.
- Taille des cartes proportionnelle à la taille de l'archétype sur le visage (fourmi 0,10, scarabée 0,14, mouche 0,10) : même échelle pour toute la feuille, pour la future « taille venue du papier ».
- Mille-pattes : plus tard, sur une mise en page `B` (même principe : les QR codes disent quelle mise en page lire).

### Réalisé
- `layout.js` (mise en page `A`, millimètres, QR codes `FTD1:A:TL/TR/BL/BR`, groupes Fourmis 3 / Scarabées 2 / Mouches 3), `sheetSvg.js` (SVG à l'échelle, QR codes module par module), `feuille.html` à la racine (bouton Imprimer caché à l'impression, `@page A4`).
- `qrcode-generator@1.4.4` chargé à la demande (`src/utils/loadScript.js`).
- Vérifié : feuille affichée et imprimée en PDF ; le joueur a dessiné sur ce PDF (`assets/maux/pdf2png.png`) et la feuille a été relue en entier (F.2). Reste à l'imprimer sur papier et à lire les QR codes avec un téléphone.

## References
- [Feuille de route — § 3, la feuille de cartes](../docs/roadmap.md#3-numérisation-papier--la-feuille-de-cartes-phase-2)

## Definition of Done
- [ ] Feuille imprimée sur une imprimante de bureau : QR codes entiers, cartes complètes
- [ ] Les 4 QR codes se lisent avec l'appareil photo d'un téléphone
