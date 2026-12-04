# Story E.7 - Menu principal Jouer / Créer / Partager

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P1 (Important)  
**Estimate:** 4 hours

## User Story
En tant que joueur, je veux un menu qui s'ouvre progressivement, Jouer d'abord, puis Créer, puis Partager, pour découvrir le jeu étape par étape sans être submergé.

## Acceptance Criteria
- [x] AC1: Écran d'accueil avec le titre « Face Tower Defence » et trois entrées : **Jouer**, **Créer**, **Partager**
- [x] AC2: **Jouer** est toujours disponible et mène à la liste des niveaux (E.5)
- [x] AC3: **Créer** est visible mais verrouillé, avec la condition affichée : « Gagne un niveau pour débloquer »
- [x] AC4: **Partager** est visible mais verrouillé : « Termine un niveau que tu as créé pour débloquer »
- [x] AC5: Les niveaux se débloquent un par un (niveau 2 après victoire au niveau 1…)
- [x] AC6: La progression est sauvegardée sur l'appareil et survit à un rechargement. Si le stockage est indisponible (navigation privée), le jeu fonctionne quand même, sans sauvegarde
- [x] AC7: La caméra n'est demandée qu'au lancement d'un niveau, pas à l'ouverture du menu
- [x] AC8: Mention visible à l'accueil : « La caméra reste sur ton appareil. Rien n'est filmé ni envoyé. »

## Tasks
- [x] Écrans HTML/CSS : accueil, liste des niveaux (remplace l'écran « Démarrer » actuel)
- [x] `src/core/Progress.js` : lecture et écriture `localStorage` dans des `try/catch`
- [x] Brancher la victoire (E.5) sur le déblocage du niveau suivant et de **Créer**
- [x] Bouton « Retour au menu » sur les écrans de victoire et de fin de partie
- [x] Déplacer `mindarThree.start()` au lancement d'un niveau ; libérer la caméra au retour au menu

## Dev Notes
- En phase 1, **Créer** et **Partager** se débloquent mais mènent à un écran « Bientôt ». Le flux de déblocage est en place pour les phases 2 et 3.
- Clés de stockage proposées : `ftd.progress.v1` → `{ levelsWon: [], createUnlocked: false, shareUnlocked: false }`.
- Mode développeur : un paramètre d'URL `?unlock=all` déverrouille tout pour tester.
- Déjà posé par E.5 : liste des niveaux sur l'écran de démarrage (`#level-list`, `main.js`), `?level=…` présélectionne un niveau, et « Niveau suivant » / « Rejouer » rechargent la page (`goToLevel()`). Victoire : `game.onVictory({ level, organs })`, à brancher sur `Progress.js`.

### Réalisé
- **Accueil** (`#menu-home`) : titre « Face Tower Defence », entrées **Jouer** (niveaux gagnés / total), **Créer** et **Partager**. Verrouillées : grisées en pointillé, la condition écrite dessous ; un tap les secoue. Débloquées : écran « Bientôt » qui dit ce qu'elles feront (`#menu-soon`). Mention caméra en bas. Navigation entre les vues sans rechargement, bouton « ← Menu ».
- **Niveaux** (`#menu-levels`, liste d'E.5) : ✓ gagné, numéro = ouvert, 🔒 + « Gagne « titre du précédent » » = verrouillé. Niveau mis en avant : celui de `?level=…` s'il est ouvert, puis le suivant après une victoire, sinon le premier ouvert pas encore gagné. `?level=…` ouvre directement cette liste.
- **`src/core/Progress.js`** : clé `ftd.progress.v1` → `{ levelsWon, createUnlocked, shareUnlocked }`, lecture validée (donnée illisible = on repart de zéro). Tout `localStorage` est dans des `try/catch` : stockage bloqué → progression en mémoire et une ligne dans le menu (« Ce navigateur ne garde rien… »). `recordWin(id)` renvoie ce qui vient de se débloquer. `?unlock=all` : tout ouvert, rien n'est écrit.
- **Victoire** : la progression est enregistrée ; l'écran affiche « 🔓 Niveau débloqué : … » (première victoire) et « 🔓 Créer est débloqué dans le menu » (première victoire tout court).
- **Sans recharger la page** (fini les `goToLevel()` / `location.assign`) :
  - `GameManager.init()` ne garde que ce qui ne dépend pas du niveau : MindAR, scène, ancres, occluder, surface, maillage du visage, debug des routes (qui suit les nouveaux systèmes) ;
  - `_createLevelSystems()` / `_teardownLevel()` : or et PV, maux, talismans, pouvoirs, malus des organes, état de la partie (fin, victoire, pause, organes morts, phase `idle`) ;
  - **Rejouer / Niveau suivant** → `switchLevel(level)` : caméra et boucle de rendu restent allumées, le niveau repart au récit d'ouverture ;
  - **Menu** (victoire et défaite) → `leaveLevel()` : boucle arrêtée, systèmes détruits, **caméra coupée** (`mindarThree.stop()`, le voyant s'éteint), canvas vidé. Relancer un niveau rappelle `start()` (même page : pas de nouvelle demande d'autorisation sur la plupart des navigateurs) ;
  - interface : écouteurs branchés **une seule fois** (`setupUIOnce`), chaque partie enregistre sa remise à zéro (`levelResets`) : or, barres de vie, écrans de fin et de récit, préparation, pause, curseur de vitesse réappliqué, toasts, viseur, consignes, Temps suspendu, pouvoir par défaut ;
  - `initDebugLandmarks` n'est appelé qu'au premier `start()`.
- **Vérifié dans le navigateur** (banc d'essai, format 375 × 812, stockage vidé au départ) :
  - accueil : Jouer « 3 niveaux », Créer et Partager verrouillés avec leur condition ; Créer touché → secousse, on reste à l'accueil ; aucune caméra (GameManager pas initialisé) tant qu'on est dans le menu ;
  - niveaux : 1 ouvert et mis en avant, 2 et 3 verrouillés ;
  - niveau 1 gagné par le robot : « 🔓 Niveau débloqué : Ce qui bourdonne », « 🔓 Créer est débloqué dans le menu », sauvegarde écrite ;
  - **Niveau suivant** : niveau 2 au récit d'ouverture, 400g, 0 talisman (les 5 du niveau 1 retirés de la scène), organes pleins (l'œil détruit au niveau 1 revient, voile de l'œil effacé), vague 1/4, pouvoir remis au Souffle ;
  - défaite forcée → **Menu** : accueil, HUD caché, systèmes du niveau à `null`, Jouer « 1 / 3 niveau gagné », Créer ouvert → écran « Bientôt » ; liste : 1 ✓, 2 ouvert et mis en avant, 3 verrouillé ;
  - niveau 2 relancé depuis le menu : pas d'écouteur en double (un clic sur un talisman = un mode placement, 3 maux tués = 3 toasts, un clic sur pause = une bascule, un tap sur le nez = un toast), aucun objet en trop dans la scène ;
  - défaite → **Rejouer** : même niveau, tout remis à zéro ;
  - rechargement : progression conservée ; stockage bloqué (simulé) : la progression marche en mémoire, `persistent = false` ; `?unlock=all` : tout ouvert, rien d'écrit.
  - Pas encore essayé sur téléphone : couper puis rallumer la caméra dans la même page (iPhone : vérifier qu'aucune nouvelle autorisation n'est demandée en relançant un niveau depuis le menu).

## References
- [Feuille de route — décision 1 (progression des menus)](../docs/roadmap.md#1-décisions-actées-27112026)
- `index.html` (`#level-list`), `src/main.js` (`startLevel`, `goToLevel`)

## Definition of Done
- [x] Parcours complet testé : accueil → niveau 1 → victoire → Créer débloqué (banc d'essai)
- [x] Rechargement de la page : progression conservée (banc d'essai)
- [ ] Testé sur appareil
