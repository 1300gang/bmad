# Story H.1 - Le cordon qui pend sur le visage

**Epic:** H - Phase 4 « Approfondir » : talismans combinatoires et conseil  
**Priority:** P0 (Bloquant)  
**Estimate:** 4 hours

## User Story
En tant que joueur, je veux voir les perles et la plume pendre sous le talisman, sur ma peau, pour lire la puissance d'un talisman à la longueur de son cordon.

## Acceptance Criteria
- [x] AC1: Sous le bijou, un **cordon fin** porte les perles dans l'ordre où elles ont été enfilées, la **plume** au bout
- [x] AC2: Le cordon **pend vers le bas de l'écran** (gravité de l'écran) en suivant la peau : quand on penche la tête, il se remet à pendre vers le bas
- [x] AC3: Il **se balance** un peu quand il change de direction (ressort amorti), sans traverser la peau
- [x] AC4: Chaque perle a sa couleur (Ambre, Grenat, Jade, Azur, Onyx) avec un liseré sombre, lisible sur la peau ; chaque plume a sa forme et sa couleur
- [x] AC5: Une perle qui vient d'être enfilée glisse le long du cordon jusqu'à sa place
- [x] AC6: Coût raisonnable sur téléphone : le chemin sur la peau n'est recalculé que si la tête a tourné de quelques degrés ou si le cordon change

## Tasks
- [x] `TalismanLook.js` : `Cord` (cordon ouvert, perles, plume)
- [x] `TalismanSystem` : gravité de l'écran dans l'espace du visage, marche sur la peau, cache, ressort
- [x] Libérer le cordon avec le bijou

## Dev Notes
- Gravité : le bas de l'écran (`-Y` de la caméra) ramené dans l'espace local du visage par la rotation de `faceAnchor.group`, puis projeté sur le plan de la peau à chaque pas.
- Pas sur la peau : départ au bord du bijou, une perle tous les 0,022, la plume 0,016 après la dernière perle ; chaque point est reprojeté sur la tête (`HeadSurface.project`).


### Réalisé
- **`TalismanLook.js`** : `Cord` — fil (ruban ouvert sur la peau), perles (corps coloré + liseré sombre, aplaties sur la peau), plume à plat (liseré, vane, barres du faucon / pic / chouette / aigle, œil du paon, queue fourchue de l'hirondelle, rachis). Nœuds en ressort amorti (raideur 90, amortissement 11) : léger balancement. Une perle neuve part du bijou et glisse à sa place.
- **`TalismanSystem`** : gravité = bas de l'écran ramené dans l'espace du visage (`matrixWorld` inverse) ; chemin marché sur la peau (`HeadSurface.project` à chaque pas), recalculé seulement si la gravité a tourné de plus de 3° ou si le cordon change. Peau tournée vers le bas (dessous du menton) : on descend le long du visage.
- Vérifié (banc d'essai, faux MindAR avec roulis ajouté) : 4 cordons sur front, joues et menton ; tête penchée de 30° → les cordons repartent vers le bas en ~0,5 s, à 1–2° de la verticale de l'écran (16° pour une Égide sur le côté courbe de la joue : le fil suit la peau).

## References
- [Feuille de route § 4](../docs/roadmap.md#4-talismans-combinatoires--piste-pour-la-phase-4), story [H.0](H.0.story.md)

## Definition of Done
- [x] Cordons visibles et qui pendent vers le bas sur les 3 zones, tête droite et penchée (banc d'essai)
- [x] Testé sur appareil (téléphone)
