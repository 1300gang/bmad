# Story E.6 - Pouvoir d'organe : le Souffle

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P1 (Important)  
**Estimate:** 6 hours

## User Story
En tant que joueur, je veux déclencher un pouvoir en visant avec ma tête et en ouvrant la bouche au bon moment, pour intervenir moi-même dans la bataille avec mon corps.

## Acceptance Criteria
- [x] AC1: Une **jauge du Souffle** se remplit à chaque mau éliminé (10 éliminations par défaut, réglable)
- [x] AC2: Jauge pleine : l'icône de la bouche pulse et un **viseur fixe** apparaît au centre de l'écran
- [x] AC3: **Visée** : le joueur bouge la tête pour amener un groupe de maux sous le viseur
- [x] AC4: **Déclenchement** : ouvrir grand la bouche pendant au moins 150 ms
- [x] AC5: **Effet** : souffle au point du visage situé sous le viseur. Dégâts et recul pour tous les maux dans un rayon donné, volants compris
- [x] AC6: Retour clair : onde visuelle, son, petite secousse, jauge vidée
- [x] AC7: **Bouche détruite = pouvoir perdu** jusqu'à la fin de la partie
- [x] AC8: Une ouverture de bouche quand la jauge n'est pas pleine ne fait rien (pas de déclenchement accidentel en parlant)

## Tasks
- [x] Vérifier ce que MindAR 1.2.5 expose par image (blendshapes ? landmarks bruts ?) et choisir la mesure d'ouverture
- [x] Module `src/systems/OrganPowerSystem.js` : jauge, état armé, détection, effet
- [x] Viseur en HTML/CSS (centre écran) + raycast du centre de l'écran vers l'occluder pour trouver le point d'impact
- [x] Réutiliser `Enemy.pushBack()` (E.3) pour le recul
- [x] Jauge dans le HUD, près de l'icône de la bouche
- [x] Réglages dans `balance.js` (`powers.BREATH` : kills requis, rayon, dégâts, recul, seuil d'ouverture)

## Dev Notes
- **Mesure d'ouverture** : utiliser le blendshape `jawOpen` s'il est disponible. Sinon, la distance entre les landmarks 13 (lèvre haute) et 14 (lèvre basse), divisée par la largeur du visage (234 ↔ 454) pour ne pas dépendre de la distance au téléphone.
- Seuil avec hystérésis (ex. déclenche au-dessus de 0,35, se réarme sous 0,2) pour éviter les doubles déclenchements.
- Le viseur est fixe à l'écran et c'est le visage qui bouge dessous : c'est la « visée avec le visage » du document de vision.
- Valeurs de départ : rayon 0,10, dégâts 25, recul 0,08.
- Les pouvoirs des yeux et du nez viendront en phase 4, sur le même module.

### Réalisé
- **Mesure de l'ouverture** : MindAR 1.2.5 crée le FaceLandmarker de MediaPipe avec `outputFaceBlendshapes: true` et expose `mindarThree.getLatestEstimate()` → `{ metricLandmarks, faceMatrix, faceScale, blendshapes }`. On lit le blendshape **`jawOpen`** (0–1, non filtré). Secours si absent : écart des lèvres 13–14 / largeur du visage 234–454, ramené à 0–1 par `lipRatioFull` (0,3). La console indique la mesure utilisée. `null` quand le visage est perdu (pas de tir).
- **Seuils** (`powers.BREATH` dans `balance.js`, communs aux 3 presets) : déclenche au-dessus de **0,5** pendant **0,15 s**, se réarme sous **0,25**. Les seuils de la story (0,35 / 0,2) étaient pensés pour l'écart des lèvres ; avec `jawOpen`, parler monte plutôt vers 0,1–0,35. Après l'armement, il faut une **nouvelle** ouverture : une bouche déjà ouverte quand la jauge se remplit ne tire pas.
- **Module** `src/systems/OrganPowerSystem.js` : jauge (`charge` / `kills`), armé, visée, détection, tir, onde sur la peau. Événements `change`, `armed`, `fired`, `lost`. `GameManager` l'alimente (éliminations, bouche détruite) et le met à jour seulement pendant une vague et hors pause.
- **Visée** : rayon caméra → centre de l'écran, converti dans l'espace local de la tête, contre la surface (`HeadSurface.raycast()`, nouveau). Le centre est ramené au canvas de rendu (`getBoundingClientRect`), qui peut déborder de l'écran.
- **Zone touchée** : un cylindre de rayon `radius` autour du rayon de visée, donc « tout ce qui est sous le viseur », mouches comprises, même si le viseur est à côté de la tête. Les maux plus loin que le point visé + `radius` (derrière la tête) sont épargnés. **Rayon 0,14** au lieu de 0,10 : à 0,10 le cercle faisait ≈ 67 px sur un écran de 375 px, un cinquième de la largeur du visage, trop petit pour attraper un groupe.
- **Effet** : 25 dégâts à chaque mau de la zone, recul de 0,08 pour les survivants (`Enemy.pushBack()`, E.3 : glissade pour les rampants, spirale qui s'élargit pour les mouches, plafonnée à leur altitude de départ). Les victimes du Souffle sont marquées (`killedByBreath`) et ne remplissent pas la jauge (sinon un bon tir rechargeait presque tout). `enemyKilled` transporte maintenant le mau (`detail.enemy`).
- **Interface** :
  - jauge : fine barre rose sous la barre de vie de la bouche ; pleine, elle pulse avec l'icône de la bouche ; grisée quand la bouche est détruite ;
  - viseur au centre (HTML/CSS) : cercle pointillé qui tourne, à la taille réelle de la zone à la profondeur du point visé ; un disque intérieur grandit avec l'ouverture de la bouche (plein et plus clair = seuil atteint) ; consigne « Ouvre grand la bouche ». Visible seulement armé, pendant une vague, hors pause ;
  - tir : onde sur la peau au point visé (même ruban que l'Éventail), onde à l'écran depuis le viseur, secousse de 0,35 s, son de souffle, toast « 💨 Souffle ! 3 maux touchés » (ou « dans le vide ») ;
  - jauge pleine : son + toast « Souffle prêt : vise avec ta tête, ouvre grand la bouche » ; bouche détruite : toast « le Souffle est perdu ».
- **Vérifié dans le navigateur** (banc d'essai : faux MindAR avec `getLatestEstimate()`, bouche et pose de tête réglables) :
  - jauge à 7/10 après la vague 1 du niveau 2, armée pendant la vague 2, viseur caché en préparation ;
  - **parler** (ouverture qui oscille entre 0,1 et 0,35 pendant 2 s) : pas de tir ; ouverture à 0,8 pendant **0,1 s** : pas de tir ; maintenue : tir après **0,15 s** ; bouche gardée ouverte ensuite : pas de second tir ;
  - zone : fourmi sur la peau sous le viseur tuée, scarabée à 0,07 du rayon 50 → 25 PV + recul 0,08, mouche sur le rayon devant le visage tuée, fourmi à 0,14 et fourmi derrière la tête intactes ;
  - victimes du Souffle non comptées dans la jauge ; pause : viseur caché, pas de tir ; bouche détruite : pouvoir perdu, jauge grisée, les éliminations ne la remplissent plus ;
  - secours par les lèvres (sans blendshapes) : la mesure suit l'ouverture (0,13 / 0,42 / 0,72 / 1 pour 0 / 0,3 / 0,6 / 1 ; le modèle canonique a les lèvres un peu entrouvertes) ;
  - niveau 3 complet sans erreur : en tirant tête droite dès que la jauge est pleine, 2 tirs dans le vide ; en tournant la tête vers le plus gros groupe, 2 tirs (2 puis 3 maux tués d'un coup). La jauge se remplit environ une fois toutes les 1,5 vagues.
  - Pas encore essayé avec une vraie bouche : les seuils de `jawOpen` sont à vérifier sur téléphone, en parlant et en bâillant.

## References
- [Feuille de route — phase 1 et pouvoirs de la phase 4](../docs/roadmap.md#2-les-phases)
- `src/systems/TowerSystem.js` (raycast de placement, à réutiliser pour le viseur)

## Definition of Done
- [ ] Déclenchement fiable bouche ouverte, aucun faux déclenchement en parlant normalement (vérifié en simulation, à confirmer avec une vraie bouche)
- [ ] Le pouvoir change l'issue d'une vague difficile
- [x] Testé sur appareil (retour du joueur le 04/12/2026 : « ça fonctionne super bien »)
