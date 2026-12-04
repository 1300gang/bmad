# Story E.4 - Malus des organes : yeux, bouche, nez

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P1 (Important)  
**Estimate:** 7 hours

## User Story
En tant que joueur, je veux voir mon visage se dégrader différemment selon l'organe touché, pour sentir les dégâts et devoir jouer avec ces handicaps.

## Acceptance Criteria
- [x] AC1: **Yeux, un côté par œil** : flou croissant sur la moitié ~~d'écran~~ **du visage** du côté de l'œil, puis une tache sombre qui grandit. Œil détruit = **tout ce côté de la vue** noir (grand panneau accroché au visage), jusqu'à la fin de la partie ; deux yeux détruits = écran entièrement noir *(changé après essais : un effet à l'écran s'évite en déplaçant la tête, un masque limité au visage ne suffisait pas)*
- [x] AC2: **Bouche** : un nuage nauséabond (verdâtre, semi-transparent) ancré sous la bouche, qui grossit et monte avec les dégâts. Bouche détruite = le bas du visage est masqué (menton, bouche, talismans du menton)
- [x] AC3: **Nez** : ~~un écoulement part des narines et descend vers la lèvre~~ une cascade exagérée (dessin animé) part des narines, passe sur les lèvres et descend au menton ; sa longueur et son épaisseur suivent les dégâts. Sang par défaut, morve en option dans `balance.js`. **Toboggan** : les rampants qui marchent dedans vont plus vite *(changé après essai : l'écoulement réaliste n'apportait rien)*
- [x] AC4: Le nuage, l'écoulement **et les effets des yeux** sont **accrochés au visage** (ils suivent la tête) *(les yeux étaient d'abord à l'écran)*
- [x] AC5: Les effets évoluent en douceur (interpolation), sans à-coups quand les PV changent
- [x] AC6: Paliers et intensités réglables dans `balance.js`
- [ ] AC7: Coût en performance < 3 ms par image sur téléphone (mesuré sur ordinateur : 0,05 ms de JS par image ; reste à mesurer sur téléphone, flou compris)

## Tasks
- [x] Remplacer l'overlay de cécité unique (`#blindness-overlay`) par deux overlays gauche/droite (devenus deux ellipses de flou qui suivent le visage)
- [x] Tache sombre : ~~dégradé radial CSS~~ dessinée sur le maillage du visage, son rayon suit les PV de l'œil
- [x] Nuage de bouche : 6 à 10 sprites Three.js semi-transparents ancrés sur le landmark de la bouche, qui dérivent lentement
- [x] Écoulement du nez : ruban ancré sous les narines, qui s'allonge vers la lèvre puis le menton (cascade + toboggan)
- [x] Module `src/systems/OrganFxSystem.js` alimenté par `onOrganHealthChange` (finalement lu à chaque image, voir Réalisé)
- [x] Ajouter `organFx` dans `balance.js` (paliers, couleurs, choix sang/morve)

## Dev Notes

### Paliers proposés (en % de PV)
| PV | Yeux | Bouche | Nez |
|----|------|--------|-----|
| 100–61 % | rien | rien | rien |
| 60–31 % | flou léger du côté | petit nuage | goutte |
| 30–1 % | flou fort + tache qui grandit | nuage sur la bouche | coulée jusqu'à la lèvre |
| 0 % | moitié d'écran noire | bas du visage masqué | coulée continue |

- **Côté de l'écran** : la caméra frontale est affichée en miroir. L'œil gauche du joueur apparaît donc à **gauche** de l'écran. À vérifier sur l'appareil avant de câbler.
- Le D.1 actuel combine les deux yeux dans un seul overlay plein écran (`main.js`, `updateBlindness`). On le découpe par côté.
- `backdrop-filter` sur deux demi-écrans coûte cher sur les vieux téléphones : limiter le rayon de flou et le désactiver si les FPS chutent.
- Piste pour plus tard : que l'écoulement agisse sur le jeu (les rampants glissent plus vite dessus). Pas dans cette story.

### Réalisé
- Fichiers : `src/systems/OrganFxSystem.js` (nouveau), `BALANCE.organFx` dans `balance.js` (commun aux 3 presets), `#eye-fx-left` / `#eye-fx-right` dans `index.html` et `style.css`. `#blindness-overlay` et `updateBlindness` (`main.js`) sont supprimés.
- **Intensité** : pour chaque organe, k = 0 au-dessus de `start` (60 % des PV), puis monte jusqu'à 1 à 0 PV. Les valeurs affichées suivent la cible en douceur (`smoothing`, ≈ 1 s pour arriver). `OrganFxSystem.update()` lit `economySystem.organs` à chaque image (au lieu de `onOrganHealthChange`, qui ne sert qu'aux changements de PV) : l'interpolation et les animations ont besoin de tourner en continu.
- **Yeux** (deuxième version, après retour : à l'écran, il suffisait de déplacer la tête pour échapper au malus) :
  - **Accrochés au visage**, une moitié du visage par œil. Le noir et la tache sont peints sur le **maillage du visage de MindAR** (`mindarThree.addFaceMesh()`, 468 sommets, il couvre aussi les yeux et la bouche). Une copie du maillage reçoit une « jupe » qui déborde du contour du visage de 12 % de sa largeur et s'estompe : pas de bord net.
  - Shader : la moitié se mesure dans l'espace du maillage (distance à l'axe front-nez-menton, rapportée à la demi-largeur du visage). Tache sombre centrée sur l'œil (milieu des deux paupières), à partir de 30 % des PV, rayon jusqu'à 42 % de la largeur du visage, limitée à son côté.
  - La tache se dessine **après tout le reste, par-dessus tout** : les talismans et les maux dessous disparaissent aussi. On efface la profondeur (en réactivant l'écriture de profondeur, sinon l'effacement ne fait rien), une passe de profondeur garde la surface la plus proche, puis la couleur : pas de double opacité là où le nez cache la joue.
  - **Œil détruit** (troisième version, après retour : noircir seulement le visage faisait « masque ») : un **grand panneau noir** (4 m de côté), enfant du maillage du visage, posé de face à la profondeur des yeux et centré sur l'axe du visage. Il cache tout ce côté de la vue, bien au-delà du visage, et suit la tête (rotation et inclinaison comprises). Opaque à 97 % jusqu'à l'axe, il s'estompe sur l'autre moitié (25 % de la demi-largeur). Un seul plan pour les deux yeux, opacité = max des deux côtés : deux yeux détruits = écran entièrement noir, **sans ligne au milieu** (avant, les deux bords doux laissaient une bande visible). Dessiné en tout dernier, sans test de profondeur.
  - **Flou** : une ellipse HTML par œil (`backdrop-filter`, masque radial aux bords doux), placée à chaque image sur la boîte écran des points du contour de cette moitié. Elle suit la tête et floute aussi les maux et talismans. Cachée quand le visage est perdu. Flou de 0 à 6 px, qui s'efface quand le noir arrive.
  - Plus besoin de deviner le miroir : chaque œil est retrouvé dans le maillage.
  - Le flou, la tache et le panneau sont sous le HUD : on joue encore avec un œil détruit.
  - **Flou coûteux** : si les FPS passent sous 20 pendant 3 s alors que le flou est actif, il est coupé, remplacé par un voile gris sur la même ellipse, et un toast prévient le joueur (une seule fois par partie).
- **Bouche** : 9 bouffées vertes (texture dessinée en canvas, pas de fichier) qui montent depuis le dessous de la bouche ; nombre, taille, hauteur et opacité suivent k. Bouche détruite : les bouffées se figent sur le bas du visage, sur un voile dense qui masque la bouche, le menton et les talismans du menton.
- **Nez** (deuxième version : cascade + toboggan, piste 1 choisie) :
  - Une cascade par narine qui suit les landmarks : narine (entre 97/98 et 326/327) → lèvre du haut (37/267) → lèvre du bas (84/314, elle passe devant la bouche) → sous la lèvre (83/313) → menton (201/421, 208/428, 171/396). Courbe Catmull-Rom reparamétrée par la longueur : elle avance à vitesse régulière.
  - Style dessin animé : contour sombre, corps de couleur franche, reflet clair sur un côté ; des bouillons descendent le long de la coulée ; grosse goutte au bout qui palpite. Largeur jusqu'à 0,04 (`nose.width`).
  - Paliers : la narine gauche coule d'abord jusqu'à la lèvre (60→30 %), la droite suit ; au palier fort les deux descendent jusqu'au menton. Arrivées au menton, des gouttes tombent ; nez détruit : deux cascades complètes, bouillons plus rapides, gouttes plus fréquentes.
  - **Toboggan** : un rampant dont la position, vue de face, est dans une coulée (largeur + 0,02) va 1,8× plus vite vers son organe (`nose.slide`). Enemy a un `slideFactor` consommé à chaque image comme `slowFactor`, il se combine avec l'Ancre. Distance mesurée vue de face (x, y) : les rampants marchent sur l'occluder, en retrait du vrai visage où est posée la coulée. Pas d'effet sur les mouches. Appliqué par GameManager pendant le jeu, pas en pause.
  - `fluid: 'snot'` donne de la morve verte translucide.
- **Accroche** : le maillage du visage pour les yeux ; des anchors MindAR pour la bouche et le nez (bouche, commissures, menton, et les 8 points de chaque cascade). Le nuage et l'écoulement sont posés sur les landmarks, pas sur l'occluder, qui est en retrait du vrai visage : ils collent à la vidéo et ne sont pas cachés.
- Vérifié dans le navigateur (scène de test aux positions réelles des landmarks) :
  - paliers 100 / 50 / 20 / 0 % pour chaque organe ;
  - interpolation sans à-coup (nez de 100 à 20 % : k monte en douceur jusqu'à 0,67 en ≈ 1,5 s) ;
  - coupure du flou simulée à 12 fps ;
  - yeux (deuxième version) : faux maillage construit avec le modèle canonique et la triangulation de MindAR ; tache + flou à 20 %, œil détruit tête tournée dans 3 poses (le voile suit, les talismans de ce côté disparaissent), voile gris quand le flou est coupé, flou caché quand le visage est perdu ;
  - panneau de l'œil détruit : couvre tout son côté, suit la tête tournée et inclinée ; deux yeux détruits : écran noir partout (pixel le plus clair 6,7 / 255 sur trois lignes qui traversent le visage, pas de ligne au centre) ;
  - cascade du nez à 50 / 20 / 0 % ; toboggan : rampant dans la coulée 1,8× plus rapide (0,0317 contre 0,0176 en 0,5 s), aucun effet hors de la coulée ni sur une mouche ;
  - coût du JS : 0,05 ms par image sur ordinateur (yeux : 0,04 ms, cascade : 0,07 à 0,14 ms).
  - Pas encore vu sur téléphone, ni sur une vraie vidéo de visage.

### Le nez : pistes
Retour : l'écoulement réaliste n'apportait pas grand-chose. Pistes proposées :
1. **Exagéré façon anime + toboggan** — ✅ retenue et réalisée (voir Réalisé).
2. **Éternuements** : sous 60 %, le nez éternue au hasard : la scène AR tremble et les talismans ne tirent plus pendant ~1 s. Plus souvent quand le nez est très abîmé.
3. **Le sang attire les maux** : plus le nez saigne, plus les maux (surtout les mouches) le visent et accélèrent en s'en approchant.
4. **Plus d'odorat** : le nez abîmé coupe les alertes d'arrivée des maux (sons, indicateurs). Suppose d'avoir d'abord ces alertes.

### Autre retour d'essai (hors E.4)
- Portée de l'Épine (ATTACK) ×1,5 dans les 3 presets (EASY 0,18 → 0,27, NORMAL 0,15 → 0,225, HARD 0,13 → 0,195) : la bouche tombait avant qu'on ait le temps de la protéger et de voir les autres malus.

## References
- [Feuille de route — décision 5](../docs/roadmap.md#1-décisions-actées-27112026)
- Story D.1 (cécité progressive, remplacée par cette story)
- `src/main.js` (overlay de cécité), `index.html` (`#blindness-overlay`)

## Definition of Done
- [ ] Les 4 organes ont un malus distinct et reconnaissable
- [ ] On peut encore jouer avec un œil détruit
- [ ] Testé sur appareil
