# Story F.4 - Appendices animés : pattes, roues, chenilles, ailes, hélice

**Epic:** F - Phase 2 « Créer ses maux »  
**Priority:** P1 (Important)  
**Estimate:** 6 hours

## User Story
En tant que joueur, je veux que le jeu ajoute à mon dessin des pattes qui marchent, des roues qui tournent, des chenilles, des ailes qui battent ou une hélice, pour que mon mal ait l'air vivant sans que j'aie à dessiner l'animation.

## Acceptance Criteria
- [x] AC1: L'appendice est dessiné **autour du corps** dessiné par le joueur, dans le même style (trait noir, façon dessin), et animé en boucle
- [x] AC2: **Pattes** *(révisé à la demande du joueur : « juste 4 pattes en tube grossier avec un coude », en animation procédurale)* : 4 tubes épais (cuisse + jambe, un coude), accrochés aux bords du corps devant et derrière ; les **pieds restent posés sur la peau** et font un pas (en arc) quand le corps s'éloigne ; marche par paires diagonales ; longueur selon la fiche ; le mal piétine quand il attaque
- [x] AC3: **Roues** *(révisé à la demande du joueur : « en 3D, juste un cercle qui tourne pour montrer que ça roule »)* : 4 roues en 3D (deux de chaque côté), un anneau épais + une croix de rayons, intérieur blanc ; elles tournent selon la distance parcourue et se tournent vers la caméra
- [x] AC4: **Chenilles** : une bande de chaque côté, les maillons défilent
- [x] AC5: **Ailes de mouche** : deux ailes translucides nervurées, derrière le corps, qui battent
- [x] AC6: **Hélice** : pales au-dessus du corps qui tournent, avec un disque flou
- [x] AC7: **Rien d'ajouté** : le dessin seul (si le joueur a dessiné ses pattes)
- [x] AC8: En jeu, le **corps** garde la taille de l'archétype (× Taille) ; les appendices dépassent autour. L'animation va plus vite quand le mal attaque, et s'arrête quand il est figé (Temps suspendu)
- [x] AC9: Purement cosmétique : aucune règle ne dépend de l'appendice (décision 8)

## Tasks
- [x] `src/core/MauLook.js` : composition des images (corps + appendice) en une planche, une fois par mal et par réglage ; textures par image partagées par tous les maux du même dessin
- [x] `src/entities/LegRig.js` : pattes procédurales (`LegRig`)
- [x] `src/entities/WheelRig.js` : roues en 3D (`WheelRig`)
- [x] `src/entities/Rigs.js` : `makeRig()` et rendu de toutes les pattes et roues en instances (`RigRenderer`)
- [x] `Enemy` : le dessin change d'image selon le temps d'animation
- [x] La fiche (F.3) joue la même planche

## Dev Notes
- Convention de dessin (feuille, F.1) : **tête en haut**. Le jeu tourne déjà le haut du dessin dans le sens de marche (E.2) : le corps est vu de dessus, d'où les roues et chenilles vues de dessus.
- Points d'accroche des pattes : pour chaque hauteur, le premier et le dernier pixel opaque de la ligne (silhouette réelle du dessin, pas son rectangle).
- Planche : 6 images pour chenilles et hélice, 4 pour les ailes ; une texture par image (même source, envoyée une seule fois à la carte graphique). Les pattes et les roues ne sont plus dans l'image (voir Réalisé).

### Réalisé
- **Roues, chenilles, ailes, hélice** : `MauLook.composeLook` dessine les images autour du corps (silhouette ligne par ligne), recadre au plus près de toute l'animation et donne `aspect`, `bodyScale` et `center` (centre du CORPS, pivot du sprite). `Enemy` change `material.map` selon `_animT × fps`. Ailes agrandies après un premier essai (trop cachées sous le corps).
- **Pattes procédurales** (retour du joueur, sur le modèle des créatures procédurales qu'il a montrées) — `src/entities/LegRig.js` :
  - accroches lues dans le dessin (bords du corps à 30 % et 70 % de sa hauteur, un peu à l'intérieur du trait) ; couleur = moyenne du quart le plus sombre des pixels du dessin, assombrie si trop claire (un mal au feutre bleu a des pattes bleu foncé) ;
  - place idéale de chaque pied : sur le plan de la peau sous le corps, vers l'extérieur et vers l'avant (pattes avant) ou l'arrière ; un pied ne bouge pas tant qu'il est posé ;
  - un pas part quand un pied est à plus de `0,62 × cuisse` de sa place ; son partenaire diagonal part avec lui (trot), l'autre paire attend qu'il soit posé ; un pied beaucoup trop loin (recul, Bourrasque) part quoi qu'il arrive ; le pied atterrit un peu en avant, posé sur la peau par `HeadSurface.projectAlongNormal` (un seul rayon par pas) ; durée du pas selon la vitesse du corps (0,09 à 0,22 s), arc au-dessus de la peau ;
  - IK à 2 os : genou vers l'extérieur et vers le haut ; si le pied est trop loin, la patte se tend et s'étire comme un tuyau ;
  - le corps se soulève un peu quand une paire est en l'air ; son trottinement est calmé (× 0,35) : ce sont les pattes qui marchent ;
  - arrivé sur l'organe : il piétine, une paire après l'autre ;
  - figé (Temps suspendu) : les pattes s'arrêtent avec lui ;
  - dimensions en fraction du corps : cuisse = jambe = 0,34 / 0,46 / 0,62 (courtes / moyennes / longues), rayon des tubes 0,085 ; face caméra, hanches à 0,12 sous le centre du dessin (décollé d'une demi-taille) ; à plat (touche B), au ras du dessin.
- **Rendu** : `RigRenderer` (`src/entities/Rigs.js`, un par `EnemySystem`) : `InstancedMesh` de cylindres ouverts (cuisses, jambes, jambes de force), de sphères (hanches, genoux, pieds), de roues et d'intérieurs de roues ; `MeshLambertMaterial` + couleur par instance, `frustumCulled = false`. **4 appels de dessin** quel que soit le nombre de maux ; chaque rig se dessine lui-même (`rig.draw(renderer, couleur)` → `segment`, `joint`, `wheel`) ; capacité doublée à l'image suivante si elle manque ; libéré avec l'`EnemySystem`.
- **Roues en 3D** (retour du joueur : « juste un cercle qui tourne pour montrer que ça roule sur le visage ») — `src/entities/WheelRig.js` :
  - 4 roues, accroches lues dans le dessin (bords du corps à 22 % et 78 % de sa hauteur), chacune reliée au corps par une jambe de force ; rayon 0,2 × corps ;
  - une roue = anneau épais (tore, 0,22 × rayon) + croix de rayons + moyeu, à l'encre du dessin, et un disque intérieur blanc papier (non éclairé, comme les dessins) ;
  - rotation = distance parcourue le long du sens de marche ÷ rayon (× 1,5, dessin animé) : recul (Éventail, Bourrasque) → elle tourne à l'envers ; vérifié : le haut de chaque roue avance dans le sens de marche, des deux côtés ;
  - **la roue se tourne vers la caméra** : son axe pivote autour du sens de roulement (entre 0,15 et 0,95 rad au-dessus de l'horizontale), lissé. Peau vue de face → roue penchée (une roue droite serait vue par la tranche) ; bord du visage → roue droite, vue de profil. Position de la caméra dans l'espace des maux : `EnemySystem.eyeLocal`, mise à jour à chaque image (option `camera` de l'`EnemySystem`) ;
  - arrivé sur l'organe : patinage sur place (9 rad/s), le corps vibre ; en roulant, petite vibration ; trottinement du dessin presque coupé (× 0,15) ;
  - aperçu de la fiche : la même roue dessinée en 2D (`draw2d`), œil de l'aperçu au-dessus.
- Vérifié : simulation du `LegRig` seul (60 images/s, virages puis arrêt) : 0 glissement de pied posé, jamais les deux paires en l'air (sauf 1 image à 3 corps/s), pas en trot synchronisés, piétinement à l'arrêt ; en jeu (banc d'essai, niveau d'essai) : 5 fourmis à pattes, 40 tubes + 60 sphères, tête tournée, rendu à plat et face caméra, mort d'un mal → ses pattes disparaissent, aucune valeur invalide ; roues : niveau 1 avec pattes et roues mêlées, roues qui tournent à l'envers pendant les reculs (72 images) et patinent sur l'organe, tête tournée (roues droites de profil, penchées de face), rendu à plat, aperçu.

## References
- [Feuille de route — décision 8](../docs/roadmap.md)
- `src/entities/Enemy.js` (`_buildVisual`, `_animate`), `src/core/SpriteLibrary.js`

## Definition of Done
- [x] Les 6 choix vus dans la fiche et en jeu (banc d'essai)
- [ ] Pas de baisse de FPS visible avec 20 maux animés
- [ ] Testé sur appareil
