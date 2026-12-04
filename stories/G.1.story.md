# Story G.1 - Éditeur de niveau : vagues, maux, rythme, or de départ

**Epic:** G - Phase 3 « Créer ses niveaux, puis Partager »  
**Priority:** P0 (Bloquant)  
**Estimate:** 5 hours

## User Story
En tant que créateur, je veux composer les vagues de mon niveau avec mes maux, en choisissant combien, dans quel ordre et à quel rythme ils arrivent, et avec combien d'or on commence, sans rien taper d'autre que des choix simples, au doigt.

## Acceptance Criteria
- [x] AC1: Fiche du niveau : **Titre**, **Or de départ** (− / +, par 50, de 100 à 2000, avec ce qu'il permet : « de quoi poser 4 Épines »)
- [x] AC2: **Vagues** : chaque vague est une carte « Vague 2 · 9 maux » avec ↑ ↓ (ordre), ⧉ (dupliquer), 🗑 (supprimer, jamais la dernière). **＋ Ajouter une vague** en bas
- [x] AC3: Dans une vague, des **groupes** qui passent l'un après l'autre : le mal (menu : **mes maux** du bestiaire, puis les **maux du jeu** fourmi, scarabée, mouche, frelon), son dessin, le **nombre** (− / +), le **rythme** (très lent, lent, normal, rapide, nuée) et l'**attente avant** (tout de suite, 1, 2, 4, 8 s). ＋ Ajouter des maux, 🗑 retirer un groupe
- [x] AC4: Bornes de l'éditeur : 20 vagues, 8 groupes par vague, 1 à 50 maux par groupe
- [x] AC5: Tout est **enregistré tout de suite** (le texte, une fraction de seconde après la frappe)
- [x] AC6: Supprimer un mal du bestiaire qui sert dans un niveau : la confirmation le dit, et le niveau garde un mal du jeu du même archétype à sa place
- [x] AC7: Un niveau créé ne mélange pas les maux « en jeu » (F.5) : ce que le créateur a choisi est exactement ce qui apparaît
- [x] AC8: 🗑 Supprimer le niveau (avec confirmation)

## Tasks
- [x] `src/ui/LevelEditorUI.js` : liste de mes niveaux + éditeur
- [x] `src/levels/editorModel.js` : niveau neuf, opérations sur les vagues (les textes restent à leur place, voir G.2), bornes
- [x] `EnemySystem` : remplacement F.5 seulement si `swapDefaults`
- [x] `CreateUI` : suppression d'un mal utilisé

## Dev Notes
- Le rythme est le `delay` du format E.5 : très lent 2,5 s, lent 1,6 s, normal 1 s, rapide 0,6 s, nuée 0,35 s.
- L'éditeur travaille directement sur un niveau au format E.5 : ce qui est enregistré est jouable et partageable tel quel.

### Réalisé
- **`editorModel.js`** : `newLevel`, `addWave` / `duplicateWave` / `moveWave` / `removeWave` (avec les chapitres), `addGroup` / `removeGroup`, `setCount`, `setWait`, `setGold`, `mauRefs` / `usesMau` / `replaceMauRef`, `RHYTHMS`, `WAITS`, `EDITOR_LIMITS`.
- **`LevelEditorUI.js`** : titre, signature, or (− / +, « de quoi poser N Épines »), cartes de vague (↑ ↓ ⧉ 🗑, « Vague 2 · 10 maux »), groupes (vignette du dessin, menu Mes maux / Maux du jeu, − ×5 +, Rythme, Attente avant, ✕). Changement de structure → enregistré et redessiné tout de suite ; texte → enregistré 0,4 s après la frappe (et en quittant le champ).
- **`EnemySystem`** : option `swapDefaults` (vraie seulement pour les niveaux du jeu), réglée par `main.js` via `game.swapDefaults` avant `setLevel` / `switchLevel`.
- **Fiche du mal** : supprimer un mal cité par des niveaux le dit (« un scarabée du jeu y prendra sa place ») et le remplace par son archétype.
- Vérifié (banc d'essai) : niveau de 3 vagues composé par l'interface ; dupliquer / supprimer / monter / descendre ; mal supprimé → remplacé par `BEETLE` ; niveau du jeu toujours avec les maux en jeu (`swapDefaults` vrai, aperçu « Fourmi 1 »), niveau créé sans (`false`).

## References
- `src/levels/levelFormat.js` (E.5), `src/config/maux.js` (F.0)

## Definition of Done
- [x] Un niveau de 3 vagues composé au doigt, rechargé, identique (banc d'essai)
- [ ] Testé sur appareil
