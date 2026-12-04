# Story E.5 - Niveaux, vagues, victoire et textes de récit

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P0 (Bloquant)  
**Estimate:** 6 hours

## User Story
En tant que joueur, je veux enchaîner plusieurs vagues avec un temps de préparation entre elles et un récit qui les accompagne, pour vivre un niveau complet avec un début et une fin.

## Acceptance Criteria
- [ ] AC1: Un **niveau** est un objet de données : titre, argent de départ, liste de vagues, textes de récit
- [ ] AC2: Entre deux vagues, une **phase de préparation** : le joueur place ses talismans puis appuie sur « Lancer la vague »
- [ ] AC3: Le HUD affiche la vague courante sur le total (« Vague 2/5 »)
- [ ] AC4: **Victoire** quand toutes les vagues sont terminées et qu'il reste au moins un organe. L'écran de victoire montre les organes survivants (1 à 4)
- [ ] AC5: **Récit** : texte d'ouverture avant la première vague, texte optionnel entre les vagues (chapitre), texte de fin à la victoire
- [ ] AC6: 3 niveaux d'exemple dans `src/levels/`, de difficulté croissante, avec de courts textes de récit
- [ ] AC7: Le format est celui que l'éditeur de niveau (phase 3) produira et que le partage transportera : objet JSON sérialisable, avec un champ `version`

## Tasks
- [ ] Définir le format dans `src/levels/levelFormat.js` (doc + fonction de validation)
- [ ] Écrire `level-01.js` à `level-03.js`
- [ ] `EnemySystem` : émettre `waveCleared` quand tous les maux de la vague sont spawnés **et** morts
- [ ] `GameManager` : enchaîner préparation → vague → préparation ; remplacer l'auto-spawn de 3 s
- [ ] Écran de texte de récit (plein écran, sobre, un bouton « Continuer »)
- [ ] Écran de victoire

## Dev Notes

### Format proposé
```js
{
  version: 1,
  id: 'level-01',
  title: 'Les premières fourmis',
  startingGold: 500,
  story: {
    intro: 'Ça a commencé par un fourmillement…',
    chapters: { 3: 'Elles reviennent, plus nombreuses.' }, // avant la vague 3
    outro: 'Le calme, enfin.',
  },
  waves: [
    { spawner: [ { maux: 'ANT', count: 5, delay: 0.6 } ] },
    // …
  ],
}
```
- `maux` désigne un archétype en phase 1. En phase 2, ce sera l'identifiant d'un mau du bestiaire (dessin + archétype + options).
- Les vagues actuelles sont dans `balance.js` (`BALANCE.waves`, une seule vague). Les presets gardent les stats des maux et des talismans ; les **niveaux** portent la composition des vagues.
- Bonus de fin de vague (ex. +50 d'or) réglable dans `balance.js`, pour nourrir l'économie entre les vagues.

## References
- [Feuille de route — phases 1 et 3](../docs/roadmap.md#2-les-phases)
- `src/systems/EnemySystem.js` (`startWave`, `_runWave`), `src/config/waves.js`

## Definition of Done
- [ ] Les 3 niveaux se jouent du début à la fin
- [ ] Les textes de récit s'affichent au bon moment
- [ ] Testé sur appareil
