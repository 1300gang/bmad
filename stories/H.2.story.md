# Story H.2 - Enfiler des perles en jeu

**Epic:** H - Phase 4 « Approfondir » : talismans combinatoires et conseil  
**Priority:** P0 (Bloquant)  
**Estimate:** 4 hours

## User Story
En tant que joueur, je veux toucher un talisman déjà posé et lui enfiler une perle ou une plume avec l'or de la partie, pendant la préparation comme pendant une vague.

## Acceptance Criteria
- [x] AC1: Toucher un talisman posé (hors mode placement) ouvre **le fil** : le talisman s'allume, sa portée se dessine sur la peau
- [x] AC2: Le panneau montre le nom du talisman et sa zone, son **cordon** (perles enfilées, places libres, place de la plume) et ses **chiffres** (portée, dégâts, cadence…)
- [x] AC3: Les perles et les 2 plumes **qui conviennent à ce talisman** : couleur, nom, effet en quelques mots, prix. Grisées si cordon plein, plume déjà posée ou pas assez d'or
- [x] AC4: Toucher une perle la choisit : les chiffres montrent l'avant → après et la portée nouvelle sur la peau. **« Enfiler · 35g »** confirme
- [x] AC5: Enfiler paie, ajoute la perle au cordon, change les règles tout de suite, avec un son et un toast
- [x] AC6: Toucher ailleurs sur le visage, ✕, ou choisir un talisman à poser ferme le fil. Fin de partie, victoire : fermé
- [x] AC7: Lisible en 375 px de large, sans cacher la barre de vie des organes
- [x] AC8: Tant que le joueur n'a jamais ouvert de fil, une bulle **« Touche-moi »** au-dessus du dernier talisman posé montre où toucher (ajouté après essai : sans elle, on ne trouve pas le fil)

## Tasks
- [x] `index.html` + `style.css` : panneau `#thread-panel`
- [x] `main.js` : `setupThreadUI` (ouverture par le toucher, choix, aperçu, confirmation, or)
- [x] `GameManager` : `pickTalismanAt`, `selectTalisman`, `threadItem` (perle ou plume), événements
- [x] `TalismanSystem` : sélection (anneau de portée, aperçu), enfilage
- [x] `AudioSystem` : son de perle et de plume

## Dev Notes
- Pas de pause pendant le fil : comme pour poser un talisman, le jeu continue.
- Ni revente ni retrait de perle pour l'instant : un fil est définitif.


### Réalisé
- **`index.html` / `style.css`** : `#thread-panel` (en-tête, cordon en SVG, chiffres, rangée de perles et plumes qui défile, raison du conseil, bouton). Fil ouvert : classe `hud-threading` (barre des talismans et préparation cachées).
- **`main.js`** : `setupThreadUI` — ouverture par le toucher (`pickTalismanAt`, 70 px), choix → aperçu (avant → après, portée nouvelle en anneau pâle, organes couverts pour l'Égide), « Enfiler · 35g » / « Attacher la plume · 80g » / « Il manque 20g » ; prix et boutons suivent l'or pendant une vague ; la position de la rangée est gardée.
- **`GameManager`** : `pickTalismanAt`, `selectTalisman`, `deselectTalisman`, `previewThreadItem`, `threadItem`, `talismans`, `egidesCovering` ; événements `selectionChanged`, `threaded` (son + toast « Perle d'ambre enfilée ✓ »), `threadFailed`. Fil fermé en fin de partie et à la victoire.
- **`AudioSystem`** : `playBead` (verre qui descend), `playFeather` (souffle + note).
- Au passage : le toast « Éventail posée ✓ » devient « Éventail posé ✓ ».
- **Après essai** (le fil était introuvable sans le savoir) : `#thread-hint`, bulle « 💎 Touche-moi : perles et plume » qui suit le bijou du dernier talisman posé (`GameManager.talismanScreen`, crochet `onTalismanFrame` à chaque image), en préparation et pendant une vague, cachée en placement et fil ouvert. La toucher ouvre le fil. Au premier fil ouvert (bijou, bulle ou conseil) : `ftd.thread.learned` mémorisé, elle ne revient plus.
- Vérifié (banc d'essai) : toucher le bijou ouvre le fil, Ambre puis Azur puis Faucon au doigt, or et chiffres cohérents ; en 375 × 812 le fil fait 249 px de haut et ne touche pas les barres de vie.

## References
- Story [H.0](H.0.story.md), [H.1](H.1.story.md)

## Definition of Done
- [x] Une Épine du front enfilée de 4 perles et d'une plume au doigt, chiffres et portée cohérents (banc d'essai)
- [x] Testé sur appareil (téléphone)
