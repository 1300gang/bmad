# Story H.0 - Perles et plumes : les règles des talismans combinatoires

**Epic:** H - Phase 4 « Approfondir » : talismans combinatoires et conseil  
**Priority:** P0 (Bloquant)  
**Estimate:** 4 hours

## User Story
En tant que joueur, je veux renforcer un talisman en lui enfilant des perles et une plume, pour adapter ma défense à ce qui arrive sans changer de talisman.

## Acceptance Criteria
- [x] AC1: Un talisman reste `{ core, beads: [], feather: null, look }` (modèle de E.3). `beads` = identifiants des perles dans l'ordre du cordon, `feather` = une plume ou rien
- [x] AC2: **5 perles**, chacune avec sa couleur et un effet en quelques mots :
  - **Ambre** : +15 % de portée (les 4 talismans)
  - **Grenat** : +35 % de puissance (dégâts de l'Épine, ralentissement de l'Ancre, recul de l'Éventail, bouclier de l'Égide)
  - **Jade** : +25 % de cadence (tirs de l'Épine, impulsions de l'Éventail, recharge de l'Égide)
  - **Azur** : +50 % contre ce qui vole, et l'Épine vise d'abord ce qui vole (Épine, Ancre, Éventail)
  - **Onyx** : les tirs de l'Épine éclatent et touchent aussi les maux autour (Épine)
- [x] AC3: **2 plumes par talisman**, une spécialisation forte, souvent avec une contrepartie :
  - Épine : **Faucon** (ne vise que ce qui vole : tirs ×2, portée +30 %, dégâts ×1,5) · **Pic** (dégâts ×3, cadence ÷2 : perce les carapaces)
  - Ancre : **Chouette** (presque à l'arrêt, portée −25 %) · **Héron** (portée ×1,6, ralentit moins)
  - Éventail : **Hirondelle** (impulsions 2× plus fréquentes, recul −30 %) · **Aigle** (recul ×2, dégâts ×3, plus lent)
  - Égide : **Cygne** (bouclier ×2, recharge 2× plus lente) · **Paon** (les maux qui mordent un organe protégé se brûlent)
- [x] AC4: Les perles d'un même type s'additionnent (2 Ambre = +30 %), la plume s'applique ensuite
- [x] AC5: **Prix** : une perle coûte une part du prix du talisman, qui monte avec la longueur du cordon ; une plume coûte plus cher. Tout est réglé dans `balance.js` (les prix suivent le preset)
- [x] AC6: **Longueur maximale selon l'emplacement** : front 4 perles, joue 3, menton 2. La plume ne compte pas, une seule par talisman
- [x] AC7: `talismanRules(model)` calcule les règles effectives ; `TalismanSystem` les applique (cible, ralentissement, recul, bouclier, éclats, brûlure)

## Tasks
- [x] `balance.js` : `BEADS` (prix, longueurs, effets des perles et des plumes), partagé par les 3 presets
- [x] `talismans.js` : catalogue `BEADS` / `FEATHERS` (nom, couleur, effet, talismans concernés), `talismanRules`, `beadPrice`, `featherPrice`, `cordCapacity`
- [x] `towerSlots.js` : zone de chaque emplacement (front, joue, menton)
- [x] `TalismanSystem` : volants d'abord / seulement, multiplicateur contre les volants, éclats, brûlure du Paon, portée qui change (anneaux refaits)
- [x] `Projectile` : dégâts selon la cible, point d'impact (éclats)

## Dev Notes
- Ralentissement : on travaille sur la **force** `1 − slowFactor` (0,5 en NORMAL). Grenat l'augmente, Chouette ×1,7, Héron ×0,6, plafonnée à 0,92 (jamais d'arrêt complet).
- Le Paon ne dépend pas de l'état du bouclier : tant qu'un organe est couvert par une Égide au Paon, les maux à son contact perdent des PV.
- Les noms sont provisoires, à valider avec le reste des noms de talismans.


### Réalisé
- **`balance.js`** : `BEADS` (commun aux 3 presets) — prix (`beadShare` 0,35, `beadGrowth` 0,35, `featherShare` 0,8), longueurs (front 4, joue 3, menton 2), effets des perles, multiplicateurs des plumes, `slowMax`.
- **`talismans.js`** : catalogues `BEADS` / `FEATHERS` (nom, couleur, talismans concernés, effet en quelques mots tiré des chiffres de `balance.js`), `talismanRules` (perles additionnées puis plume), `beadPrice` / `featherPrice` / `itemPrice`, `cordCapacity`, `threadBlocker`, `withItem`, `rulesStats` (chiffres du fil, portées en cm).
- **`towerSlots.js`** : `zone` de chaque emplacement.
- **`TalismanSystem`** : cible de l'Épine (Faucon = volants seulement, Azur = volants d'abord), ×volants sur les tirs, l'Ancre et l'Éventail, éclats de l'Onyx (+ petite bulle sombre qui s'étend), brûlure du Paon (`Enemy.burn` : sans flash blanc, teinte orangée), anneaux refaits quand la portée change.
- **Équilibrage, après essai** : avec 40 % / +50 % et Grenat +30 %, un robot qui mettait son or dans les perles perdait le niveau 3 (+3 dégâts/s pour 40g, contre +10 pour une Épine neuve à 100g). Perles moins chères (Épine : 35, 45, 60, 70g), Grenat +35 %. Le **Faucon** ×2,5 ne servait à rien (une mouche meurt déjà en un tir) : il tire maintenant 2× plus, porte 30 % plus loin, ×1,5.
- Vérifié (banc d'essai) : prix 35 → 45g, cordon plein refusé (5e perle au front, 3e au menton), Faucon : 12 tirs dans la vague 2 du niveau 2, aucun sur un rampant ; Onyx : 8 éclats en une vague ; Paon : 159 images de brûlure et 2 fourmis tuées au contact de l'œil droit.

## References
- [Feuille de route § 4](../docs/roadmap.md#4-talismans-combinatoires--piste-pour-la-phase-4), story [E.3](E.3.story.md)

## Definition of Done
- [x] Chaque perle et chaque plume change vraiment la partie (banc d'essai)
- [x] Testé sur appareil (téléphone)
