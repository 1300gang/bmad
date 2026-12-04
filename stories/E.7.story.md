# Story E.7 - Menu principal Jouer / Créer / Partager

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P1 (Important)  
**Estimate:** 4 hours

## User Story
En tant que joueur, je veux un menu qui s'ouvre progressivement, Jouer d'abord, puis Créer, puis Partager, pour découvrir le jeu étape par étape sans être submergé.

## Acceptance Criteria
- [ ] AC1: Écran d'accueil avec le titre « Face Tower Defence » et trois entrées : **Jouer**, **Créer**, **Partager**
- [ ] AC2: **Jouer** est toujours disponible et mène à la liste des niveaux (E.5)
- [ ] AC3: **Créer** est visible mais verrouillé, avec la condition affichée : « Gagne un niveau pour débloquer »
- [ ] AC4: **Partager** est visible mais verrouillé : « Termine un niveau que tu as créé pour débloquer »
- [ ] AC5: Les niveaux se débloquent un par un (niveau 2 après victoire au niveau 1…)
- [ ] AC6: La progression est sauvegardée sur l'appareil et survit à un rechargement. Si le stockage est indisponible (navigation privée), le jeu fonctionne quand même, sans sauvegarde
- [ ] AC7: La caméra n'est demandée qu'au lancement d'un niveau, pas à l'ouverture du menu
- [ ] AC8: Mention visible à l'accueil : « La caméra reste sur ton appareil. Rien n'est filmé ni envoyé. »

## Tasks
- [ ] Écrans HTML/CSS : accueil, liste des niveaux (remplace l'écran « Démarrer » actuel)
- [ ] `src/core/Progress.js` : lecture et écriture `localStorage` dans des `try/catch`
- [ ] Brancher la victoire (E.5) sur le déblocage du niveau suivant et de **Créer**
- [ ] Bouton « Retour au menu » sur les écrans de victoire et de fin de partie
- [ ] Déplacer `mindarThree.start()` au lancement d'un niveau ; libérer la caméra au retour au menu

## Dev Notes
- En phase 1, **Créer** et **Partager** se débloquent mais mènent à un écran « Bientôt ». Le flux de déblocage est en place pour les phases 2 et 3.
- Clés de stockage proposées : `ftd.progress.v1` → `{ levelsWon: [], createUnlocked: false, shareUnlocked: false }`.
- Mode développeur : un paramètre d'URL `?unlock=all` déverrouille tout pour tester.

## References
- [Feuille de route — décision 1 (progression des menus)](../docs/roadmap.md#1-décisions-actées-27112026)
- `index.html` (`#start-btn`), `src/main.js`

## Definition of Done
- [ ] Parcours complet testé : accueil → niveau 1 → victoire → Créer débloqué
- [ ] Rechargement de la page : progression conservée
- [ ] Testé sur appareil
