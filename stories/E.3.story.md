# Story E.3 - Talismans : attaquer, ralentir, repousser, protéger

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P0 (Bloquant)  
**Estimate:** 8 hours

## User Story
En tant que joueur, je veux poser sur mon visage des talismans aux fonctions différentes, pour construire une défense qui combine dégâts, contrôle et protection.

## Acceptance Criteria
- [x] AC1: Les tours Laser / Missile / Tesla sont remplacées par 4 talismans, un par fonction :
  - **ATTACK** : tire sur le mau le plus proche à portée
  - **SLOW** : aura qui ralentit les maux à portée (rampants et volants)
  - **PUSH** : impulsion périodique qui repousse les maux à portée loin de leur organe cible
  - **PROTECT** : bouclier sur les organes à portée, qui absorbe des dégâts et se recharge lentement
- [x] AC2: Chaque talisman a son coût, sa portée et ses paramètres dans `balance.js` (3 presets)
- [x] AC3: Les talismans sont des **objets graphiques minimalistes posés à plat sur la peau**, comme des bijoux de visage (formes simples, couleur or ou ivoire)
- [x] AC4: L'aperçu de placement montre la portée, et pour PROTECT les organes couverts
- [x] AC5: Le bouclier est visible sur l'organe protégé (halo) et son état est lisible
- [x] AC6: L'apparence est séparée des règles : modèle `{ core, beads: [], feather: null, look }`. `beads` et `feather` restent vides en phase 1
- [x] AC7: Chaque fonction a son son (adapter `AudioSystem`)
- [x] AC8: Les emplacements sont **symétriques** : `forehead_r` utilise le landmark 297 (symétrique de 67) au lieu de 168

## Tasks
- [x] Créer `src/config/talismans.js` (remplace `towerTypes.js`), noms affichés provisoires
- [x] `balance.js` : remplacer `towers` par `talismans` dans les 3 presets
- [x] `Enemy` : ajouter un multiplicateur de vitesse individuel (`slowFactor`, réinitialisé à chaque frame)
- [x] `Enemy` : méthode `pushBack(distance)` (rampants : recul puis replacement sur la surface ; volants : orbite élargie)
- [x] `EconomySystem` : bouclier par organe (`shield`, `shieldMax`) consommé avant les PV
- [x] `TowerSystem` → `TalismanSystem` : un comportement par `core`
- [x] Remplacer les boutons de `#tower-bar` dans `index.html` et `main.js`
- [x] Corriger le landmark de `forehead_r` dans `towerSlots.js` et vérifier la symétrie des 13 emplacements en debug (touche H)

## Dev Notes

### Valeurs de départ (preset NORMAL, à équilibrer)
| Fonction | Coût | Portée | Paramètres |
|----------|------|--------|------------|
| ATTACK | 100 | 0.15 | dégâts 10, cadence 1/s |
| SLOW | 120 | 0.14 | vitesse ×0.5, pas de dégâts |
| PUSH | 140 | 0.12 | recul 0.06 toutes les 2,5 s, dégâts 2 |
| PROTECT | 150 | 0.16 | bouclier 15 PV, recharge 1 PV/s après 3 s sans coup |

- Plusieurs auras SLOW ne se cumulent pas : on garde le ralentissement le plus fort.
- PUSH ne doit pas faire sortir un rampant de la tête : après le recul, reprojeter sur l'occluder (`HeadSurface`, qui a remplacé `SurfaceCrawler` en E.0).
- Noms affichés provisoires à valider : Épine (attaquer), Ancre (ralentir), Éventail (repousser), Égide (protéger).
- Le landmark 168 est entre les sourcils (centre). La symétrie gauche/droite est une exigence du document de vision.

### Réalisé
- Fichiers : `src/config/talismans.js` (noyaux, noms, `makeTalisman`, `talismanRules`), `src/entities/TalismanLook.js` (bijoux, rubans sur la peau, couronnes), `src/systems/TalismanSystem.js` (remplace `TowerSystem.js`). `towerTypes.js` et `TowerSystem.js` supprimés.
- **Unités mesurées** sur le modèle canonique de MindAR : la largeur du visage vaut ≈ 1. Distances d'un emplacement à l'organe le plus proche, sur la vraie surface : milieu de joue → œil 0,18, nez 0,18, bouche 0,25 ; haut de joue → œil 0,26 ; menton → bouche 0,23 ; front → plus de 0,39.
- **Écart au tableau** : la portée PROTECT de 0,16 ne couvrait aucun organe. Portée retenue : 0,24 en NORMAL (milieu de joue = œil + nez, menton = bouche), 0,27 en EASY, 0,24 en HARD avec un bouclier plus faible.
- **Emplacements** : `forehead_r` 168 → 297. Le menton était 175 et 199, deux points sur l'axe central à 0,05 l'un de l'autre, étiquetés gauche/droite → vraie paire 208 ↔ 428. Les étiquettes du front sont corrigées (67/297 = extérieur, 109/338 = intérieur). Symétrie vérifiée sur la surface : chaque emplacement a son miroir à moins de 0,005. Pas encore regardé avec la touche H sur l'appareil.
- **Règles** :
  - Portées mesurées depuis le point de peau du talisman vers le point de peau du rampant, la position du volant, ou le point de peau de l'organe.
  - Ancre : `slowFactor` posé à chaque frame, consommé puis remis à 1 ; ralentit aussi l'animation ; mau teinté de bleu.
  - Éventail : ne se déclenche que si un mau est à portée (puis attend `pushInterval`). Rampant : glisse en arrière sur la peau à 0,45 u/s en gardant son cap ; volant : la spirale s'élargit.
  - Égide : comme l'Ancre, pas de cumul, l'Égide la plus forte gagne. Un nouveau bouclier arrive plein. Un organe détruit perd son bouclier.
- **Lisibilité** : aperçu = bijou fantôme + portée dessinée sur la peau ; pour l'Égide, perles fantômes autour des organes couverts et texte « Égide — protège : Nez, Œil droit ». Bouclier = couronne de 12 perles (perles allumées = bouclier restant, atténuée pendant le délai avant recharge, pulse à chaque coup) + fine barre sous la barre de vie du HUD.
- **Sons** : `playAttack`, `playSlow` (un mau entre dans l'aura), `playPush`, `playShieldHit`, `playShieldBreak` (+ toast « Bouclier brisé »).
- Boutons générés depuis `talismans.js` : les coûts suivent le preset actif.
- Correction au passage : sur un téléphone de 375 px, les boutons 🐞 et 🪧 sortaient de l'écran. La barre du haut passe maintenant à la ligne.
- Vérifié dans le navigateur (scène de test aux positions réelles des landmarks) : aperçus de l'Égide sur 4 emplacements, 5 poses, vague simulée de 40 s (tirs, ralentissements, reculs, boucliers qui encaissent puis cèdent), rampants repoussés toujours sur la peau (écart 0), ralentissement = pas divisé par 2 + teinte bleue. Barre de talismans et barres de bouclier vérifiées en 375 px.

## References
- [Feuille de route — décision 4 et § 4](../docs/roadmap.md#4-talismans-combinatoires--piste-pour-la-phase-4)
- `src/systems/TalismanSystem.js`, `src/config/talismans.js`, `src/entities/TalismanLook.js`, `src/config/towerSlots.js`

## Definition of Done
- [ ] Les 4 fonctions sont visibles et compréhensibles sans explication écrite
- [ ] Une vague peut être gagnée avec des combinaisons différentes
- [ ] Testé sur appareil
