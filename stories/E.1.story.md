# Story E.1 - Défaite : jouer jusqu'au dernier organe

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P0 (Bloquant)  
**Estimate:** 2 hours

## User Story
En tant que joueur, je veux continuer à jouer quand un organe est détruit, en subissant son malus, pour que la partie ne s'arrête que lorsque tous mes organes sont détruits.

## Acceptance Criteria
- [x] AC1: La partie se termine seulement quand les **4 organes** sont à 0 PV (aujourd'hui : 2 organes, voir `GameManager.js`)
- [x] AC2: Un organe à 0 PV est « éteint » : il ne reçoit plus de dégâts et n'est plus une cible
- [x] AC3: Les maux qui visaient un organe éteint se redirigent vers l'**organe vivant le plus proche**
- [x] AC4: Les nouveaux maux ne choisissent leur cible que parmi les organes vivants
- [x] AC5: Un toast indique l'organe détruit et le nombre d'organes restants (« 💀 Organe détruit : Œil gauche — 3 organes restants »)
- [x] AC6: L'écran de fin de partie liste les organes détruits
- [x] AC7: Le malus d'un organe éteint reste à son maximum jusqu'à la fin de la partie (réalisé en E.4 : `OrganFxSystem`, un organe à 0 PV garde son effet « détruit »)

## Tasks
- [x] `GameManager` : remplacer le seuil `_deadOrgans >= 2` par « tous les organes de `ORGAN_LIST` sont morts »
- [x] Nettoyer les commentaires et toasts incohérents (« 3 organes », « (x/3) »)
- [x] `EnemySystem.spawn()` : tirer l'organe cible parmi les organes vivants
- [x] `EnemySystem` : méthode `retargetFrom(organId)` appelée quand un organe meurt
- [x] `Enemy` : permettre de changer `getTargetPos` et `stopDistance` en cours de route
- [x] `_checkOrganDamage` : ignorer les organes éteints
- [x] Mettre à jour le texte de l'écran de fin (`main.js`, `onGameOver`)

## Dev Notes
- L'état de vie est déjà dans `economySystem.organs[id].hp`. `EnemySystem` a besoin d'un accès en lecture (callback `isOrganAlive(id)` passé par `GameManager`).
- Pour un FLYER redirigé, repartir de son orbite actuelle (pas de téléportation) : garder `_orbitRadius` et faire suivre la nouvelle cible.
- Le libellé du toast vient de `ORGANS[id].label`.

## References
- [Feuille de route — décision 5](../docs/roadmap.md#1-décisions-actées-27112026)
- `src/core/GameManager.js` (`onOrganDamage`, `_triggerGameOver`)
- `src/systems/EnemySystem.js` (`spawn`, `_checkOrganDamage`)

## Definition of Done
- [x] Logique testée jusqu'à 1, 2, 3 puis 4 organes détruits (navigateur, sans caméra)
- [x] Aucun mau bloqué sur un organe éteint
- [ ] Testé sur appareil
