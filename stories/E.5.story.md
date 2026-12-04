# Story E.5 - Niveaux, vagues, victoire et textes de récit

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P0 (Bloquant)  
**Estimate:** 6 hours

## User Story
En tant que joueur, je veux enchaîner plusieurs vagues avec un temps de préparation entre elles et un récit qui les accompagne, pour vivre un niveau complet avec un début et une fin.

## Acceptance Criteria
- [x] AC1: Un **niveau** est un objet de données : titre, argent de départ, liste de vagues, textes de récit
- [x] AC2: Entre deux vagues, une **phase de préparation** : le joueur place ses talismans puis appuie sur « Lancer la vague »
- [x] AC3: Le HUD affiche la vague courante sur le total (« Vague 2/5 »)
- [x] AC4: **Victoire** quand toutes les vagues sont terminées et qu'il reste au moins un organe. L'écran de victoire montre les organes survivants (1 à 4)
- [x] AC5: **Récit** : texte d'ouverture avant la première vague, texte optionnel entre les vagues (chapitre), texte de fin à la victoire
- [x] AC6: 3 niveaux d'exemple dans `src/levels/`, de difficulté croissante, avec de courts textes de récit
- [x] AC7: Le format est celui que l'éditeur de niveau (phase 3) produira et que le partage transportera : objet JSON sérialisable, avec un champ `version`

## Tasks
- [x] Définir le format dans `src/levels/levelFormat.js` (doc + fonction de validation)
- [x] Écrire `level-01.js` à `level-03.js`
- [x] `EnemySystem` : émettre `waveCleared` quand tous les maux de la vague sont spawnés **et** morts
- [x] `GameManager` : enchaîner préparation → vague → préparation ; remplacer l'auto-spawn de 3 s
- [x] Écran de texte de récit (plein écran, sobre, un bouton « Continuer »)
- [x] Écran de victoire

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

### Réalisé
- **Format** (`src/levels/levelFormat.js`) : celui proposé, plus `wait` (facultatif) par groupe, secondes d'attente avant le groupe, pour rythmer une vague (« les mouches arrivent 2 s après »). `validateLevel(level, { isKnownMau })` renvoie la liste des erreurs en français (version, id, titre, or, vagues, groupes, textes, clés de chapitre entre 2 et le nombre de vagues). Bornes dans `LEVEL_LIMITS` : un niveau partagé viendra peut-être d'un inconnu. Le format ne dépend pas du jeu : la question « ce mau existe-t-il ? » est posée par l'appelant. Aller-retour JSON vérifié sur les 3 niveaux.
- **Niveaux** (`level-01.js` à `level-03.js`, liste dans `src/levels/index.js`) : un niveau invalide est écarté au chargement avec ses erreurs dans la console.

  | Niveau | Vagues | Or | Maux par vague | Chapitres |
  |--------|--------|----|----------------|-----------|
  | 1. Les premières fourmis | 3 | 350 | 4 / 6 / 7 (fourmis, un scarabée à la fin) | avant 2 et 3 |
  | 2. Ce qui bourdonne | 4 | 400 | 7 / 8 / 8 / 12 (arrivée des mouches) | avant 2 et 4 |
  | 3. La nuée | 5 | 400 | 12 / 10 / 15 / 22 / 27 (tout à la fois) | avant 3 et 5 |
- **`balance.js`** : `waves` et `startingGold` quittent les presets (portés par les niveaux) ; `waveBonus` ajouté (EASY 60, NORMAL 50, HARD 40), versé à la fin de chaque vague sauf la dernière. `src/config/waves.js` (alias `TEST_WAVE`) supprimé.
- **`EnemySystem`** : `startWave(wave, index)` ; `waveCleared` part dans `update()` quand plus rien ne doit apparaître et qu'il n'y a plus aucun mau. Pas d'attente inutile après le tout dernier mau. Le délai entre apparitions suit maintenant le slider de vitesse 🐢/🐇 (le commentaire le promettait déjà). `dispose()` arrête la boucle d'apparition.
- **`GameManager`** : phases `idle → story → prep → wave → … → victory` (ou `gameover`). `setLevel()` avant `start()`, puis `beginLevel()` quand l'interface est branchée. `launchWave()` refuse hors préparation **et quand le visage n'est pas vu** (sinon les maux partiraient de nulle part). `continueStory()` pour le bouton « Continuer ». Callbacks `onPhaseChange`, `onStory`, `onVictory` ; `onGameOver` reçoit en plus le niveau et la vague atteinte. L'auto-spawn de 3 s est supprimé.
- **Interface** (`main.js`, `index.html`, `style.css`) :
  - Écran de démarrage : un bouton par niveau (le bouton « Démarrer » disparaît). `?level=level-02` présélectionne un niveau. E.7 en fera le vrai menu.
  - Récit : plein écran sombre, texte en serif, une ligne vide = un paragraphe, bouton « Continuer » (qui arrive après le texte, et ignore un tap dans les 400 premières ms). Surtitre : titre du niveau, « Vague 3 / 5 » ou « Fin ». Textes posés avec `textContent` : un niveau partagé ne pourra jamais injecter de HTML.
  - Préparation : au-dessus de la barre des talismans, la composition de la vague (dessins des maux × nombre) et « ▶ Lancer la vague N ». Le bouton affiche « Montre ton visage… » tant que le visage n'est pas détecté. Caché pendant le placement d'un talisman.
  - HUD : « Vague 2/5 », bordure rose pendant la préparation.
  - Victoire : titre du niveau, les 4 organes (pourcentage de PV, ou grisé « détruit »), « 3 organes sur 4 sauvés. », boutons « Niveau suivant : … » et « Rejouer ». Après le dernier niveau : « Tu as traversé tous les niveaux. »
  - Fin de partie : titre du niveau et vague atteinte ; « Rejouer » relance le même niveau.
  - Changer de niveau recharge la page (`?level=…`) : repartir de zéro sans rechargement (talismans, malus, caméra) viendra avec E.7.
- **Sons** : lancement de vague, vague terminée, victoire (synthétiques, `AudioSystem`).
- **Vérifié dans le navigateur**, avec un faux MindAR (visage canonique de MediaPipe, mêmes matrices d'anchors que MindAR 1.2.5), simulation pas à pas de 50 ms, Épines seulement, posées dans un ordre fixe :
  - niveau 1 : victoire, 4 organes sauvés (œil gauche 86 %) ;
  - niveau 2 : victoire, œil gauche détruit à la vague 3 (les scarabées) ;
  - niveau 3 : victoire avec 2 organes (deux essais : les deux yeux, puis bouche + œil gauche ; la cible des maux est tirée au hasard). Premier réglage trop facile (1 organe à peine touché, 395 g en trop à la fin) : vagues plus serrées, plus de scarabées et de mouches ;
  - niveau 1 sans talisman : fin de partie à la vague 1/3, écran correct ;
  - récits au bon moment (ouverture, chapitres seulement là où le niveau en a, fin avant la victoire), bonus versé sauf après la dernière vague, « Niveau suivant » et « Rejouer » ouvrent le bon niveau, bouton bloqué quand le visage est perdu, préparation cachée pendant le placement, écrans au format téléphone (375 × 812).
  - Pas encore joué sur téléphone ni avec une vraie caméra. Les niveaux sont réglés pour le preset NORMAL.

## References
- [Feuille de route — phases 1 et 3](../docs/roadmap.md#2-les-phases)
- `src/systems/EnemySystem.js` (`startWave`, `_runWave`), `src/config/waves.js`

## Definition of Done
- [x] Les 3 niveaux se jouent du début à la fin (navigateur, faux visage, voir Réalisé)
- [x] Les textes de récit s'affichent au bon moment
- [ ] Testé sur appareil
