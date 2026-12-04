# Story F.5 - Jouer ses maux : essai sur le visage, maux « en jeu » dans les niveaux

**Epic:** F - Phase 2 « Créer ses maux »  
**Priority:** P0 (Bloquant)  
**Estimate:** 3 hours

## User Story
En tant que joueur, je veux voir mes propres maux marcher sur mon visage, tout de suite depuis leur fiche, et aussi dans les niveaux du jeu, pour que mes dessins prennent vie.

## Acceptance Criteria
- [x] AC1: **▶ Essayer sur mon visage** (fiche, F.3) lance un **niveau d'essai** avec ce mal seul : récit d'ouverture = son nom et sa phrase, 2 vagues, or de départ confortable
- [x] AC2: Le niveau d'essai **n'entre pas** dans la progression (pas de niveau débloqué). Victoire : « Rejouer » et « Retour au bestiaire », pas de « Niveau suivant »
- [x] AC3: Dans les niveaux livrés, chaque mau d'un archétype est remplacé par un mal du bestiaire **en jeu** de cet archétype, tiré au hasard à chaque apparition. Les règles du niveau ne changent pas (PV, vitesse, prime de l'archétype)
- [x] AC4: Sans mal en jeu pour un archétype, le dessin par défaut reste
- [x] AC5: La préparation de la vague (E.5) montre le dessin du joueur quand il remplace l'archétype
- [x] AC6: Les dessins (corps + appendice) sont prêts **avant** la première vague : pas de rond de secours à l'apparition

## Tasks
- [x] `src/levels/trialLevel.js` : niveau d'essai fabriqué à partir d'un mal (format E.5, validé)
- [x] `EnemySystem` : remplacement au moment de l'apparition
- [x] `GameManager` / `main.js` : préparation des dessins au lancement d'un niveau, retour au bestiaire après un essai

## Dev Notes
- Un mal du bestiaire au sol et lourd remplace les scarabées, etc. : c'est l'archétype déduit de la fiche qui compte, pas le groupe de la feuille.
- Le frelon n'a pas de place dans les niveaux livrés (ils n'en contiennent pas) : on le joue en essai.

### Réalisé
- **`trialLevel.js`** : `makeTrialLevel(mau)` → niveau `essai-<id>` validé (format E.5), 600 or, 2 vagues douces (léger 4 puis 7 ; lourd 2 puis 4), récit = nom + phrase du mal. `isTrialLevel(level)`.
- **`main.js`** : `prepareLevelLooks(level)` prépare avant la première vague les dessins des maux cités et des maux « en jeu » ; `playLevel` asynchrone ; fin d'un essai : « Rejouer » et « Retour au bestiaire » (pas de suivant, pas de progression), retour sur la fiche du mal essayé, caméra coupée.
- **`EnemySystem`** : `spawn(typeDef, pickPlayed(mau))` — un mau par défaut est remplacé par un mal en jeu de son archétype, tiré au hasard à chaque apparition (PV, vitesse, prime de l'archétype inchangés).
- Préparation de vague : les vignettes montrent les dessins du joueur qui remplacent l'archétype.
- Vérifié (banc d'essai) : essai gagné de bout en bout → retour à la fiche ; niveau 1 avec Fourmi 1 (pattes) et Fourmi 2 (roues, taille L) en jeu : les deux apparaissent, animées.

## References
- `src/levels/levelFormat.js` (E.5 : « phase 2 = l'identifiant d'un mau du bestiaire »)

## Definition of Done
- [x] Essai lancé depuis la fiche, gagné, retour au bestiaire (banc d'essai)
- [x] Niveau 1 avec deux fourmis du joueur en jeu : on voit les deux dessins (banc d'essai)
- [ ] Testé sur appareil
