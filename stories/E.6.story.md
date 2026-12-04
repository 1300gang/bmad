# Story E.6 - Pouvoir d'organe : le Souffle

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P1 (Important)  
**Estimate:** 6 hours

## User Story
En tant que joueur, je veux déclencher un pouvoir en visant avec ma tête et en ouvrant la bouche au bon moment, pour intervenir moi-même dans la bataille avec mon corps.

## Acceptance Criteria
- [ ] AC1: Une **jauge du Souffle** se remplit à chaque mau éliminé (10 éliminations par défaut, réglable)
- [ ] AC2: Jauge pleine : l'icône de la bouche pulse et un **viseur fixe** apparaît au centre de l'écran
- [ ] AC3: **Visée** : le joueur bouge la tête pour amener un groupe de maux sous le viseur
- [ ] AC4: **Déclenchement** : ouvrir grand la bouche pendant au moins 150 ms
- [ ] AC5: **Effet** : souffle au point du visage situé sous le viseur. Dégâts et recul pour tous les maux dans un rayon donné, volants compris
- [ ] AC6: Retour clair : onde visuelle, son, petite secousse, jauge vidée
- [ ] AC7: **Bouche détruite = pouvoir perdu** jusqu'à la fin de la partie
- [ ] AC8: Une ouverture de bouche quand la jauge n'est pas pleine ne fait rien (pas de déclenchement accidentel en parlant)

## Tasks
- [ ] Vérifier ce que MindAR 1.2.5 expose par image (blendshapes ? landmarks bruts ?) et choisir la mesure d'ouverture
- [ ] Module `src/systems/OrganPowerSystem.js` : jauge, état armé, détection, effet
- [ ] Viseur en HTML/CSS (centre écran) + raycast du centre de l'écran vers l'occluder pour trouver le point d'impact
- [ ] Réutiliser `Enemy.pushBack()` (E.3) pour le recul
- [ ] Jauge dans le HUD, près de l'icône de la bouche
- [ ] Réglages dans `balance.js` (`powers.BREATH` : kills requis, rayon, dégâts, recul, seuil d'ouverture)

## Dev Notes
- **Mesure d'ouverture** : utiliser le blendshape `jawOpen` s'il est disponible. Sinon, la distance entre les landmarks 13 (lèvre haute) et 14 (lèvre basse), divisée par la largeur du visage (234 ↔ 454) pour ne pas dépendre de la distance au téléphone.
- Seuil avec hystérésis (ex. déclenche au-dessus de 0,35, se réarme sous 0,2) pour éviter les doubles déclenchements.
- Le viseur est fixe à l'écran et c'est le visage qui bouge dessous : c'est la « visée avec le visage » du document de vision.
- Valeurs de départ : rayon 0,10, dégâts 25, recul 0,08.
- Les pouvoirs des yeux et du nez viendront en phase 4, sur le même module.

## References
- [Feuille de route — phase 1 et pouvoirs de la phase 4](../docs/roadmap.md#2-les-phases)
- `src/systems/TowerSystem.js` (raycast de placement, à réutiliser pour le viseur)

## Definition of Done
- [ ] Déclenchement fiable bouche ouverte, aucun faux déclenchement en parlant normalement
- [ ] Le pouvoir change l'issue d'une vague difficile
- [ ] Testé sur appareil
