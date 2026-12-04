# Story E.0 - Fondations : déplacement sur la peau et debug des routes

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P0 (Bloquant)  
**Estimate:** 5 hours

## User Story
En tant que joueur, je veux que les maux glissent sur mon visage, que les mouches tournent autour de ma tête et que les talismans soient posés vers l'extérieur, pour que le jeu de base soit propre avant d'y ajouter les dessins et les nouveaux talismans.

## Constat (avant)
- Les rampants fonçaient en ligne droite vers l'organe, s'enfonçaient dans la tête, puis étaient ramenés à la surface : sauts jusqu'à **0,2 unité par image** au lieu de 0,0012, et la cible n'était jamais atteinte (mesuré avec une tête tournée comme dans MindAR).
- Les mouches orbitaient dans un plan horizontal autour de l'organe et traversaient le visage.
- 8 emplacements de talisman sur 13 ne trouvaient pas la peau, les autres étaient inclinés jusqu'à ~43° : certains talismans pointaient vers l'intérieur.

**Causes :**
1. `SurfaceCrawler` projetait vers l'origine du faceAnchor, qui est le **bout du nez** (landmark 1), situé *devant* la surface du HeadOccluder. Les rayons traversaient la tête.
2. Les anchors MindAR ont `matrixAutoUpdate = false` : leur `.quaternion` reste l'identité, donc la conversion des normales world → local était fausse dès que la tête tournait.

## Acceptance Criteria
- [x] AC1: `HeadSurface` : géométrie du HeadOccluder « cuite » en espace local du faceAnchor, projections sans conversion world, normales de sommets interpolées et toujours sortantes
- [x] AC2: Rampants : pas tangent à la peau + recollage le long de la normale lissée. Ils restent sur la surface et ne font plus de sauts
- [x] AC3: Mouches : spirale sur une coquille **au-dessus** de la peau, autour de la direction de l'organe depuis le centre de la tête. Elles passent sur les côtés et le dessus, sans jamais traverser
- [x] AC4: Organes visés = landmarks projetés sur la peau (dégâts et arrêt calculés sur ce point)
- [x] AC5: Talismans et aperçu posés avec « haut » = normale sortante, orientation appliquée directement
- [x] AC6: Debug **routes et normales** : touche R ou bouton 🐞 du HUD (téléphone). Route prévue, traînée réelle, flèches des normales (rampants, emplacements, talismans, organes), surface et centre de la tête
- [x] AC7: La recalibration du HeadOccluder (panneau debug) reconstruit la surface
- [x] AC8: Testé sur appareil (validé sur iPhone le 04/12/2026)

## Tasks
- [x] `src/utils/HeadSurface.js` (remplace `SurfaceCrawler.js`, supprimé)
- [x] `Enemy` : fonctions de pas pures (`stepCrawler`, `stepFlyer`) réutilisées par le debug pour prédire la route
- [x] `EnemySystem` : `organTargets` recalculés une fois par frame
- [x] `TowerSystem` : `slotSurface()` et `placeOnSlot()`
- [x] `src/core/DebugRoutes.js` + bouton 🐞 dans le HUD
- [x] README : section debug « Routes et normales »

## Dev Notes
- Mesures en simulation (navigateur, tête tournée et mise à l'échelle comme dans MindAR, 45 s) :
  - 8 rampants sur 8 arrivés, distance max à la peau **0**, pas max par image 0,0015 pour 0,0012 attendu
  - 4 mouches sur 4 posées, **0** image à l'intérieur de la tête, altitude minimale 0,03
  - 13 emplacements sur 13 avec une normale sortante
- `balance.js` garde son sens pour les mouches : `orbitStartRadius` = altitude de départ au-dessus de la peau, `spiralRate` = descente par seconde.
- Les mouches passent derrière la tête quand leur spirale y mène : le HeadOccluder les cache, comme une vraie mouche.

## References
- [Feuille de route](../docs/roadmap.md)
- `src/utils/HeadSurface.js`, `src/entities/Enemy.js`, `src/core/DebugRoutes.js`

## Definition of Done
- [x] Rampants sur la peau, sans enfoncement ni saut (simulation)
- [x] Mouches autour de la tête, jamais à l'intérieur (simulation)
- [x] Toutes les normales d'emplacement sortantes (simulation)
- [x] Vérifié sur appareil avec le debug 🐞
