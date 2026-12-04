# Story F.0 - Bestiaire : modèle d'un mal, stockage, écran Créer

**Epic:** F - Phase 2 « Créer ses maux »  
**Priority:** P0 (Bloquant)  
**Estimate:** 4 hours

## User Story
En tant que joueur qui a gagné un premier niveau, je veux que **Créer** ouvre mon bestiaire, la collection des maux que j'ai dessinés, gardée sur mon appareil, pour les retrouver et les faire jouer.

## Acceptance Criteria
- [x] AC1: **Créer** (débloqué) ouvre le **bestiaire** au lieu de l'écran « Bientôt »
- [x] AC2: Le bestiaire montre les maux créés en grille : dessin, nom, archétype, pastille « en jeu ». Toucher un mal ouvre sa fiche (F.3)
- [x] AC3: Bestiaire vide : un texte explique le parcours (« Imprime la feuille, dessine, scanne ») avec les deux boutons **🖨 Imprimer la feuille** (F.1) et **📷 Scanner une feuille** (F.2), toujours visibles en haut
- [x] AC4: Les maux sont gardés **sur l'appareil** et survivent à un rechargement. Stockage indisponible (navigation privée) : le bestiaire marche jusqu'au rechargement, une ligne le dit
- [x] AC5: Modèle d'un mal (prévu dès E.2) complété : `{ id, archetype, options, drawing, name, story, inGame, source }`. L'archétype est **déduit** des options (Déplacement + Corps, F.3)
- [x] AC6: Un mal du bestiaire est un « mau » comme les autres : `resolveMau(id)` le trouve, un niveau peut le citer par son identifiant (format de niveau E.5, déjà prévu)
- [x] AC7: Nouvel archétype **FRELON** (en l'air + lourd) dans `archetypes.js` et les 3 presets de `balance.js`

## Tasks
- [x] `src/core/Bestiary.js` : IndexedDB (base `ftd`, magasin `maux`), copie en mémoire pour les lectures synchrones, repli en mémoire si IndexedDB refuse
- [x] `src/config/maux.js` : options par défaut, `deriveArchetype(options)`, `resolveMau` consulte le bestiaire
- [x] `archetypes.js` + `balance.js` : HORNET
- [x] `index.html` / `main.js` / `style.css` : vue `#menu-bestiary` (grille, boutons, état vide)

## Dev Notes
- Un dessin est une image PNG transparente en data URL (≤ 256 px de côté, 20 à 60 Ko) : IndexedDB plutôt que `localStorage` (5 Mo partagés avec la progression).
- Le bestiaire est chargé une fois au démarrage (`await Bestiary.load()`), avant le premier rendu du menu ; ensuite tout est synchrone en mémoire, les écritures partent en arrière-plan.
- Options d'un mal (F.3, F.4) :
  `{ move: 'legs'|'wheels'|'treads'|'crawl'|'wings'|'rotor'|'hover', body: 'light'|'heavy', size: 'S'|'M'|'L', legs: { length: 'short'|'medium'|'long' } }`
  (paires et style des pattes retirés avec les pattes procédurales, F.4 ; une ancienne fiche qui les contient est simplement normalisée)
  - au sol : `legs`, `wheels`, `treads`, `crawl` (rien d'ajouté) ; en l'air : `wings`, `rotor`, `hover` (rien d'ajouté)
  - sol + léger = ANT, sol + lourd = BEETLE, air + léger = FLY, air + lourd = HORNET

### Réalisé
- **`Bestiary`** : `load()` (au démarrage, `await` de haut niveau dans `main.js`), `list()` (plus récents d'abord), `get/has/size`, `inGame(archetype)`, `put/putMany/remove` (écriture en arrière-plan, horodatage `updated`), `subscribe(fn)`, `persistent` (faux si IndexedDB refuse : une ligne le dit dans le bestiaire). Identifiant `m-<temps base 36>-<4 caractères>`.
- **Vue `#menu-bestiary`** (l'id `menu-create` était déjà celui du bouton de l'accueil : doublon qui cachait le bouton Créer). Grille de cartes carrées (image en `object-fit: contain`), pastille « en jeu », texte du bestiaire vide.
- **`maux.js`** : `defaultOptions(archétype)`, `normalizeOptions` (toute donnée abîmée retombe sur un choix valide), `deriveArchetype`, `resolveMau` (défauts puis bestiaire), `isDefaultMau`, `mauLabel`.
- **FRELON** (`HORNET`) : volant lourd, dans les 3 presets ; `ARCHETYPE_TRAITS` pour la ligne de comportement de la fiche.
- Vérifié (banc d'essai) : 8 maux ajoutés, rechargement → toujours là ; suppression → disparu après rechargement.

## References
- [Feuille de route — décisions 7 à 10](../docs/roadmap.md)
- `src/config/maux.js` (E.2), `src/core/Progress.js` (E.7, même principe de repli)

## Definition of Done
- [x] Bestiaire rempli, rechargement : les maux sont toujours là (banc d'essai)
- [ ] Testé sur appareil
