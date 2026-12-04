# Story E.2 - Archétypes de maux rendus comme des dessins

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P0 (Bloquant)  
**Estimate:** 6 hours

## User Story
En tant que joueur, je veux affronter des fourmis, des scarabées et des mouches qui ressemblent à des dessins posés sur mon visage, pour que le jeu ait son identité graphique et soit prêt à recevoir mes propres dessins.

## Acceptance Criteria
- [x] AC1: Les types CRAWLER / TANK / FLYER deviennent les archétypes **ANT** (fourmi), **BEETLE** (scarabée), **FLY** (mouche)
- [x] AC2: Un archétype définit : locomotion (`ground` / `air`), PV, vitesse, prime, **taille** (en unités visage) et **animation procédurale**
- [x] AC3: Chaque mau est un **plan texturé** (image PNG avec transparence) au lieu d'un cube ou d'une sphère
- [x] AC4: Les maux rampants sont posés **à plat sur la peau** (alignés sur la normale de surface) et orientés dans leur sens de marche, comme un autocollant qui avance. Devenu une option : le rendu par défaut est maintenant face caméra (voir « Ajout » plus bas)
- [x] AC5: Les maux volants font face à la caméra
- [x] AC6: Animation procédurale par archétype : fourmi (trottinement rapide), scarabée (balancement lourd), mouche (vibration et battement)
- [x] AC7: L'image est mise à l'échelle pour que son plus grand côté égale la `size` de l'archétype, quelles que soient ses dimensions d'origine
- [x] AC8: Une image de remplacement par archétype est fournie (dessin simple) et le jeu retombe sur un rond coloré si une image ne charge pas
- [x] AC9: Le modèle de données d'un mau prévoit déjà la phase 2 : `{ archetype, options: {}, drawing: null, name: null, story: null }`

## Tasks
- [x] Renommer les types dans `enemyTypes.js`, `balance.js` (3 presets), `waves`, `Enemy.js` et `README.md`
- [x] Créer `src/config/archetypes.js` (locomotion, taille, paramètres d'animation)
- [x] Remplacer `Enemy._buildMesh()` par un plan `MeshBasicMaterial({ map, transparent: true, alphaTest })`
- [x] Orienter les rampants avec la normale de `HeadSurface` (E.0)
- [x] Coder l'animation procédurale (échelle, rotation, décalage en sinus) dans `Enemy.update`
- [x] Ajouter les images de remplacement dans `assets/maux/` (ant.svg, beetle.svg, fly.svg : tout format d'image marche, PNG, SVG ou data URL)
- [x] Cache de textures partagé (`src/core/SpriteLibrary.js`, une texture par image, redessinée à 256 px max)
- [x] Marquer la story B.3 comme abandonnée dans le README

## Dev Notes
- Les animations sont **procédurales** pour qu'un dessin quelconque (phase 2) s'anime sans travail du joueur :
  - fourmi : `scaleY = 1 + 0.08·sin(t·18)`, petite rotation en zigzag
  - scarabée : roulis lent `rotZ = 0.12·sin(t·4)`, écrasement léger
  - mouche : vibration aléatoire de position + `scaleX = 1 + 0.25·|sin(t·40)|` (ailes)
- Les meshes actuels sont dans `Enemy.js` (`_buildMesh`, géométries box/sphere). Le mouvement (`_updateCrawler`, `_updateFlyer`) ne change pas.
- Plan rampant : décaler légèrement au-dessus de la surface (`surfaceOffset` très petit) pour éviter le scintillement avec l'occluder.
- Le hit flash et l'effet de mort existants doivent marcher avec le nouveau matériau (teinte via `material.color`).

### Réalisé
- `src/config/archetypes.js` (comportement) + `src/config/maux.js` (dessin, options, nom, récit) + `src/core/SpriteLibrary.js` (textures)
- Rendu : racine orientée par le déplacement (E.0) + dessin enfant animé. Rampant = plan à plat avec `polygonOffset` pour ne pas être rogné par la peau ; mouche = `THREE.Sprite`.
- Tailles (plus grand côté) : fourmi 0,10, scarabée 0,14, mouche 0,10. Réglables dans `archetypes.js`.
- Vérifié dans le navigateur : vague réelle de `balance.js`, tailles exactes, « haut » du dessin = normale et « avant » = sens de marche (produits scalaires = 1), rond de secours pour un dessin introuvable.
- À vérifier sur l'appareil : la caméra frontale est en miroir, un dessin pourrait apparaître inversé gauche/droite. Sans importance pour les dessins de remplacement, à regarder avant la phase 2 (texte dans un dessin).

### Ajout : rendu face caméra des rampants (demande après test)
- Problème : à plat, un mau sur le bord du visage est vu par la tranche, on ne le voit pas arriver.
- Deux rendus au choix, `DRAWING_STYLE.crawlers` dans `archetypes.js`, touche **B** ou bouton **🪧**, mémorisé dans `localStorage` (`ftd.drawingStyle`) :
  - `'billboard'` (défaut) : `THREE.Sprite` toujours face caméra. Juste avant le rendu, le dessin est tourné pour que sa tête pointe vers le sens de marche **projeté à l'écran** (cap lissé, gardé si le mau marche vers la caméra). Le centre est décollé de la peau d'une demi-taille le long de la normale (`billboardLift`), donc sur les bords il dépasse de la silhouette au lieu de s'enfoncer dans la joue.
  - `'flat'` : plan posé sur la peau (rendu d'origine de cette story, AC4).
- L'animation procédurale est écrite une fois (largeur, longueur, zigzag, roulis) et appliquée aux deux rendus. Changer de rendu en pleine partie reconstruit les dessins des maux vivants.
- Vérifié dans le navigateur : tête de 3/4 et visage tourné, tête du dessin = sens de marche à l'écran (produits scalaires = 1 sur 15 rampants), « haut » = normale et « avant » = marche en rendu à plat, 6 bascules sans fuite de géométrie.

## References
- [Feuille de route — décision 2 et phase 2](../docs/roadmap.md)
- `src/entities/Enemy.js`, `src/config/enemyTypes.js`, `src/core/SpriteLibrary.js`, `src/config/archetypes.js`, `assets/maux/`

## Definition of Done
- [ ] Les trois archétypes sont lisibles à bout de bras sur téléphone
- [x] Remplacer une image PNG suffit à changer l'apparence d'un mau
- [ ] Pas de baisse de FPS visible avec 20 maux à l'écran
- [ ] Testé sur appareil
