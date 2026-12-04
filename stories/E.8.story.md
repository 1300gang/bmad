# Story E.8 - Pouvoirs des yeux et du nez, bulle bonus

**Epic:** E - Phase 1 « Jouer »  
**Priority:** P1 (Important)  
**Estimate:** 6 hours

> Prévue en phase 4 (« Pouvoirs des yeux et du nez »), avancée à la demande après le test d'E.6 sur téléphone.
> Faite avant E.7. Choix du pouvoir revu après E.7 : bulle bonus à attraper avec l'organe (voir « Évolution »).

## User Story
En tant que joueur, je veux choisir quel organe lance le pouvoir quand la jauge est pleine (souffler, figer le temps en fermant les yeux, chasser les maux en tournant la tête), en attrapant un bonus avec cet organe, pour adapter mon geste à la situation et jouer avec tout mon visage.

## Acceptance Criteria
- [x] AC1: **Une seule jauge** pour les trois pouvoirs (10 éliminations par un talisman). Les victimes des pouvoirs ne la remplissent pas
- [x] AC2: **Bulle bonus** (remplace le choix au doigt) : jauge pleine → pendant une vague, une bulle ✨ apparaît à l'écran, loin du visage, et se balade. L'organe qui la touche donne son pouvoir : bouche = Souffle, un œil = Temps suspendu, nez = Bourrasque. L'organe est mis en évidence et l'icône du pouvoir prend place dans la jauge
- [x] AC3: Pas d'attrape par hasard : la bulle s'écarte des organes qui s'approchent lentement, ne s'attrape pas pendant 0,6 s après son apparition, et montre le pouvoir de l'organe qui s'approche. Hors vague, elle disparaît ; la charge est gardée
- [x] AC4: Seul le geste du pouvoir attrapé est écouté, et seulement pendant une vague. Après le tir, la jauge repart de zéro et la prochaine bulle se rattrape avec n'importe quel organe
- [x] AC5: **Bouche : le Souffle** (E.6, inchangé)
- [x] AC6: **Yeux : le Temps suspendu**. Fermer les deux yeux pendant ~0,6 s (plus long qu'un clignement) : tous les maux sont **figés** pendant 5 s (ils ne bougent plus, ne mordent plus, aucun nouveau mau n'apparaît). Les talismans continuent de tirer. Un son prévient qu'on peut rouvrir les yeux ; maux teintés de bleu glacé, voile bleuté et compte à rebours
- [x] AC7: **Nez : la Bourrasque**. Tourner la tête franchement à gauche ou à droite (~25°) : les maux **du côté où l'on regarde** sont chassés vers ce côté (glissade sur la peau vers l'oreille, mouches soufflées) et prennent un peu de dégâts. Le HUD montre combien de maux il y a de chaque côté
- [x] AC8: Organe détruit = son pouvoir est perdu (les yeux : quand les deux sont détruits), il n'attrape plus la bulle. Si c'était le pouvoir attrapé, la bulle repart, la charge est gardée
- [x] AC9: Pas de déclenchement accidentel : seuils avec hystérésis et durée de maintien, nouveau geste exigé après avoir attrapé la bulle

## Tasks
- [x] `OrganPowerSystem` : jauge commune, pouvoir choisi, disponibilité par organe, détection générique (seuil / réarmement / maintien) branchée sur le geste du pouvoir choisi
- [x] Bulle bonus : apparition loin des organes, balade, évitement, attrape par l'organe le plus proche, retour si l'organe meurt ; position des organes à l'écran (`GameManager._organScreen`)
- [x] Mesure des yeux fermés : blendshapes `eyeBlinkLeft` / `eyeBlinkRight` ; secours par l'ouverture des paupières (landmarks 159–145 / 33–133 et 386–374 / 362–263)
- [x] Mesure de la rotation de la tête : matrice de l'ancre du visage dans le repère caméra ; côté à l'écran
- [x] `EnemySystem.freeze(s)` : mouvement, morsures et apparitions suspendus ; `Enemy` : teinte glacée
- [x] `Enemy.pushAlong(dir, d)` : glissade latérale (rampant), spirale relancée depuis une position déplacée (volant)
- [x] HUD : bulle bonus, ligne de jauge sous les organes, organe du pouvoir en évidence, consignes (bulle, yeux, nez), voile du Temps suspendu, rafale de la Bourrasque
- [x] Sons : bulle, temps figé, reprise, bourrasque
- [x] Réglages dans `balance.js` : `powers.kills`, `powers.FREEZE`, `powers.GUST`, `powers.BONUS`

## Dev Notes
- Fermer les yeux, c'est ne plus voir l'écran : le retour du Temps suspendu doit être **sonore** au déclenchement.
- La bulle doit obliger à bouger la tête, mais pas au point de sortir le visage du champ : elle reste au milieu de l'écran (x 14–86 %, y 26–70 %, à l'écart du HUD et des talismans).
- La Bourrasque ne touche que la moitié du visage du côté regardé : pousser aussi l'autre moitié enverrait ses maux vers le nez et les yeux.
- Le côté est celui vers lequel pointe le nez **à l'écran** (vue miroir de la caméra frontale) : « je tourne la tête à gauche » = le nez part à gauche de l'écran = les maux partent à gauche.

### Réalisé
- **Jauge commune** : `powers.kills` (10) dans `balance.js`, au lieu de `powers.BREATH.kills`. Les victimes des pouvoirs sont marquées `killedByPower` (ex-`killedByBreath`) et ne la remplissent pas.
- **Choix (première version, remplacée par la bulle bonus, voir « Évolution »)** : chaque ligne `.organ-hp` du HUD est cliquable (zone de tap agrandie par padding + marge négative, `pointer-events: auto` alors que le HUD laisse passer les taps). `GameManager.selectPower(id)` ; un organe dont le pouvoir est perdu affiche le toast de perte. Le pouvoir choisi : lignes en rose (les deux yeux pour le Temps suspendu), icône du pouvoir et jauge sous la dernière ligne de ses organes ; jauge pleine → les icônes de ses organes pulsent.
- **`OrganPowerSystem`** : `POWER_DEFS` (organes, icône, textes), `ORGAN_POWER`, `POWER_ORDER` (repli : Souffle → Bourrasque → Temps suspendu). Détection commune : déclenche au-dessus de `trigger` pendant `hold`, puis il faut repasser sous `rearm` ; changer de pouvoir exige aussi un retour au repos. Événements `change`, `armed`, `select` (`auto` quand c'est un repli), `fired` (`power` + détail), `lost` (`power`). `onOrganDied(organId)` remplace `setLost()`.
- **Temps suspendu** :
  - mesure : `min(eyeBlinkLeft, eyeBlinkRight)` (il faut fermer les deux yeux), secours par hauteur / largeur de chaque œil (159–145 / 33–133, 386–374 / 362–263) ramenée à 0–1 entre `earOpen` 0,26 et `earClosed` 0,08 ;
  - seuils : 0,5 pendant **0,6 s**, réarmement sous 0,3 ;
  - `EnemySystem.freeze(s)` : `update()` ne bouge plus les maux et ne compte plus les morsures (les morts sont ramassés) ; `_pauseableWait` ne décompte plus (aucune apparition) ; un mau qui apparaît pile pendant le gel est figé aussi ; événement `unfrozen` à la fin. Le gel suit le temps de jeu (s'arrête en pause) ;
  - retours : son cristallin au déclenchement (on a les yeux fermés), flash bleuté, voile bleuté sur les bords, compte à rebours en bas de l'écran (à la place de la consigne, les toasts occupent le haut), maux teintés bleu glacé (`Enemy.setFrozen`), son de reprise.
- **Bourrasque** :
  - mesure : matrice de l'ancre du visage dans le repère caméra, `yaw = atan2(avant.x, avant.z)`. MindAR retourne l'image de la caméra frontale **avant** le suivi et ne retourne que la vidéo en CSS : le rendu 3D correspond donc à ce qu'on voit, x caméra = x écran, pas de correction miroir ;
  - seuils : 25° pendant 0,12 s, réarmement sous 12° ;
  - effet : les maux dont la position latérale (axe local X, du côté où pointe le nez) dépasse `-margin` (0,05) prennent 5 dégâts et sont chassés de 0,3 : `Enemy.pushAlong(dir, d)` → rampant : glissade sur la peau à 0,9 u/s (`Enemy.slideCrawler`, s'arrête quand la normale est à moins de ~12° de la direction, au bord de la tête) ; volant : sa spirale repart d'une position déplacée (`retargetFlyer`) ;
  - pourquoi une moitié seulement : pousser tout le visage vers la gauche enverrait les maux de droite sur le nez et les yeux ;
  - retours : consigne `◀ 2  Tourne la tête  5 ▶` (maux de chaque côté à l'écran, flèche qui s'allume avec la rotation, barre de maintien), traînées de vent CSS vers le côté regardé, secousse, son de vent, toast « Bourrasque ! N maux chassés ».
  - dégâts 5 au lieu de 10 : à 10, toutes les mouches (10 PV) de la moitié mouraient, ce n'était plus une poussée.
- **Sons** : `playFreeze`, `playUnfreeze`, `playGust` ; jauge pleine et choix d'un pouvoir armé : `playBreathReady`.
- **Vérifié dans le navigateur** (banc d'essai : faux MindAR avec `eyeBlinkLeft/Right`, paupières mobiles, pose de tête réglable) :
  - choix : toucher un œil → Temps suspendu (deux lignes en rose, jauge sous l'œil droit), le nez → Bourrasque ;
  - Temps suspendu : clignement 0,3 s → rien ; yeux mi-clos (0,4) pendant 1 s → rien ; fermés → déclenché après **0,6 s** ; pendant 2 s : aucun mau ne bouge (0 déplacement), organes intacts, horloge des apparitions arrêtée ; une Épine posée à côté tue une fourmi figée (et la jauge repart) ; fin du gel : teinte normale, les maux repartent, voile et consigne cachés ;
  - secours paupières (sans blendshapes) : 0,03 / 0,41 / 0,79 / 1 pour des yeux fermés à 0 / 0,3 / 0,6 / 1 ;
  - Bourrasque : 20° → rien (flèche allumée à 80 %) ; coup de tête de 0,05 s à 32° → rien ; 32° tenu → déclenchée en 0,15 s ; nez vers la droite de l'écran → les 4 maux à droite / au milieu chassés vers la droite (x 0 → 0,27 ; ceux déjà au bord de la tête bloqués à l'oreille) ; vers la gauche sans maux → « dans le vide » ;
  - organes : œil gauche détruit → Temps suspendu gardé ; les deux → perdu, repli sur le Souffle, charge gardée (10/10), toucher un œil mort → toast de perte ;
  - niveau 3 complet avec un robot qui alterne les pouvoirs : victoire, aucune erreur ; Temps suspendu sur 2, 16 et 5 maux, Bourrasque sur 1 à 7 maux ;
  - HUD au format téléphone (375 × 812) : lignes de 22 à 26 px de haut, consigne et compte à rebours lisibles au-dessus des talismans.
  - Pas encore essayé avec un vrai visage : seuils des yeux (regarder l'écran vers le bas ferme un peu les yeux) et sens de la Bourrasque à confirmer sur téléphone.

### Évolution : la bulle bonus (après le test sur téléphone)
Demande : « que le bonus soit à toucher avec l'organe sur l'écran pour obliger le visage à bouger ». Le choix au doigt dans le HUD est retiré.
- **`OrganPowerSystem`** : `selected` vaut `null` tant que la bulle n'est pas attrapée. `bonusOut` = jauge pleine, rien d'attrapé, un pouvoir encore disponible. `orb` = `{ placed, visible, x, y, r, heading, age, near }` en pixels CSS de la fenêtre. `catchWith(organId)` arme le pouvoir de l'organe (public pour les tests). Après le tir, `selected` repasse à `null`. `select()`, `POWER_ORDER` et l'événement `select` sont supprimés ; nouveaux événements `bonus` (première apparition pour cette charge), `caught` (`power`, `organId`, `x`, `y`), `released` (l'organe du pouvoir attrapé est mort, la bulle repart).
- **Position des organes à l'écran** : option `organScreen(id, out)` → `GameManager._organScreen` projette l'ancre de l'organe avec la caméra dans le rectangle du canvas (même repère que la vidéo affichée : MindAR retourne l'image avant le suivi). `null` sans visage.
- **Bulle** (`powers.BONUS`) :
  - apparition : au premier tirage (parmi 24) à plus de `avoid + 20` px de tous les organes visibles, sinon le plus éloigné ; elle attend que le visage soit là ;
  - balade à `speed` 45 px/s, cap qui dérive au hasard, rebond sur les bords de la zone ;
  - évitement : à moins de `avoid` 120 px d'un organe, son cap tourne (6 rad/s) vers l'opposé, pondéré par la proximité. Un visage immobile ou qui se balance ne l'attrape pas ; un mouvement voulu (même lent mais insistant) l'attrape ;
  - attrape : l'organe vivant le plus proche, à moins de `radius + reach` (28 + 6 px), après `grace` 0,6 s ; `near` = pouvoir de cet organe à moins de deux fois cette distance (aperçu) ;
  - hors vague (préparation, récit, pause, fin) : cachée, nouvelle position à la vague suivante, pas de nouvelle annonce.
  - `reach` d'abord à 18 : en visant avec le nez en diagonale, l'œil (≈ 57 px au-dessus du nez à l'écran) l'attrapait en passant. À 6, l'organe doit vraiment entrer dans la bulle.
- **Interface** : `#power-orb` (bulle rose et blanche, anneau pointillé qui tourne, flotte ; montre ⏳ / 💨 / 🌬️ et s'agite quand un organe s'approche), placée par `transform` à chaque image. Jauge dans sa propre ligne `#power-row` sous les organes (✨, puis l'icône du pouvoir attrapé ; pulse quand la bulle est là ou le pouvoir prêt). Lignes de l'organe du pouvoir en rose (pas un organe détruit : `:has(.organ-icon-dead)`). Attrape : deux anneaux d'éclat sur place, l'icône du pouvoir file vers la jauge (Web Animations), qui rebondit. Consigne en bas « ✨ Touche la bulle : œil, nez ou bouche ». Toasts : « ✨ Bonus ! Touche la bulle avec un œil, le nez ou la bouche », puis le geste du pouvoir attrapé ; « ✨ La bulle repart : attrape-la avec un autre organe ». Son `playBonus` (scintillement), `playBreathReady` à l'attrape.
- **Corrigé en testant** : un mau rampant apparu pile sur le milieu du visage (x = 0, point 10 du front ou 152 du menton) pouvait ne jamais se poser : le rayon de projection passait entre deux triangles, `initCrawler` renvoyait `null` à chaque image, le mau restait figé et **la vague ne finissait jamais**. `Enemy.initCrawler` réessaie en décalant à peine le point vers sa cible (1 %, 3 %, 10 %, 25 %, ± 0,002 en x). Balayage du milieu du visage : 71 points sans projection, 71 posés.
- **Vérifié dans le banc d'essai** (faux MindAR : `__stub.setOffset(x, y)` déplace le visage dans le champ, robot qui amène un organe sur la bulle) :
  - apparition à 145 px de l'organe le plus proche, toast, consigne, jauge ✨ qui pulse ;
  - visage immobile pendant toute une vague (15 s) : jamais attrapée, au plus près 115 px ; visage qui se balance (± 40 px) 12 s : au plus près 87 px ;
  - attrape en 0,5 à 1 s à 250 px/s : bouche → Souffle (viseur affiché), œil gauche → Temps suspendu (les deux lignes des yeux en rose, consigne « Ferme les yeux »), nez → Bourrasque ; chacun se tire ensuite par son geste et la bulle revient à la jauge pleine suivante ;
  - délai : bulle posée sur la bouche, attrapée à 0,60 s, pas avant ; aperçu ⏳ quand l'œil est à 48 px ;
  - nez détruit pendant qu'on tient la Bourrasque : « La bulle repart », charge gardée (10/10), rattrapée avec la bouche ;
  - entre deux vagues : cachée, revient ailleurs sans nouvelle annonce ;
  - niveau 3 complet avec un robot qui attrape chaque bulle avec un organe au hasard puis fait le geste : **victoire**, aucune erreur, 7 bulles, 7 attrapes par l'organe visé, 7 pouvoirs tirés.

## References
- [E.6 — le Souffle](E.6.story.md)
- [Feuille de route — phase 4](../docs/roadmap.md#phase-4--approfondir)

## Definition of Done
- [ ] Fermer les yeux fige bien les maux, un clignement ne fait rien
- [ ] La Bourrasque part du bon côté (vérifier la vue miroir sur téléphone)
- [ ] Attraper la bulle avec l'organe voulu est faisable sans sortir le visage du champ (taille de la bulle, `reach`, vitesse à régler sur téléphone)
- [ ] Un visage qui ne fait que regarder l'écran ne l'attrape jamais
- [ ] Testé sur appareil
