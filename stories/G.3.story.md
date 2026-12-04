# Story G.3 - Traverser son niveau : validation, Partager débloqué

**Epic:** G - Phase 3 « Créer ses niveaux, puis Partager »  
**Priority:** P0 (Bloquant)  
**Estimate:** 3 hours

## User Story
En tant que créateur, je veux jouer mon niveau sur mon visage depuis l'éditeur ; quand je le gagne, il est marqué « traversé » et je peux le partager. Règle fondatrice : on ne partage que ce qu'on a soi-même traversé.

## Acceptance Criteria
- [x] AC1: **▶ Traverser mon niveau** (éditeur) le lance sur le visage. Il n'entre pas dans la progression des niveaux du jeu
- [x] AC2: Victoire : le niveau est marqué **traversé** (« ✓ Niveau traversé : tu peux le partager »). Fin de partie : « Rejouer » et « Retour à l'éditeur », pas de « Niveau suivant »
- [x] AC3: **Toute modification retire la validation** : titre, textes, vagues, or… et aussi un mal du niveau qui change d'archétype dans sa fiche (corps ou déplacement). Un nouveau dessin ou un nouveau nom ne la retire pas
- [x] AC4: Le premier niveau traversé **débloque Partager** dans le menu (« 🔓 Partager est débloqué »)
- [x] AC5: L'éditeur dit toujours l'état : ✓ traversé, ou « pas encore traversé : gagne-le pour pouvoir le partager », ou ce qui manque (un titre)
- [x] AC6: Après la partie (gagnée, perdue ou quittée), retour sur l'éditeur de ce niveau

## Tasks
- [x] `src/levels/fingerprint.js` : empreinte du niveau (JSON aux clés triées + archétype de chaque mal cité)
- [x] `Progress.unlockShare()`
- [x] `main.js` : genre du niveau (jeu, essai, créé, reçu) → progression, boutons de fin, retour

## Dev Notes
- La validation garde l'**empreinte** du niveau gagné ; « traversé » = l'empreinte du niveau actuel est la même. Rien à surveiller à chaque modification : l'empreinte change d'elle-même.
- Genre d'un niveau, par le préfixe de son id : niveaux du jeu (liste `LEVELS`), `essai-` (F.5), `n-` (créé), `r-` (reçu).

### Réalisé
- **`fingerprint.js`** : `stableJson` (clés triées), `hashText` (cyrb53), `levelFingerprint(level)` (chaque mal cité suivi de son archétype), `isValidated(rec)`.
- **`levelKind(level)`** (`levels/index.js`) : `campaign`, `trial`, `mine`, `received` ; `main.js` en déduit la progression, le bouton de retour (« Menu », « Retour au bestiaire », « Retour à l'éditeur », « Retour aux niveaux ») et la vue de retour.
- Victoire d'un niveau créé : empreinte enregistrée si le niveau n'a pas changé depuis le lancement (le jeu joue une copie), « ✓ Niveau traversé : tu peux le partager », `Progress.unlockShare()` → « 🔓 Partager est débloqué dans le menu ».
- **État dans l'éditeur** : vert (traversé, 📤 Envoyer ce niveau), orange (pas encore / modifié depuis ta victoire), rouge (titre manquant, mal introuvable : ▶ désactivé).
- **Fiche du mal** : « Il joue dans un de tes niveaux traversés : changer son corps ou son déplacement retire la validation. »
- Vérifié (banc d'essai) : gagné → traversé ; titre modifié → plus traversé ; titre remis → traversé de nouveau (même empreinte) ; corps du mal passé à lourd → plus traversé ; sans `unlock=all`, Partager verrouillé puis débloqué par la victoire.

## Definition of Done
- [x] Niveau créé gagné → traversé, Partager débloqué ; titre modifié → plus traversé (banc d'essai)
- [ ] Testé sur appareil
