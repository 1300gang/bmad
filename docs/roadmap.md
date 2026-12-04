# Face Tower Defence — feuille de route

> Un tower defence sur son propre visage.
> Version **ludique** de la démarche Super 1300, en miroir de **Portrait Augmenté**
> (version narrative, où l'on raconte son histoire telle qu'elle est).
> Face Tower Defence garde une part de récit : on y raconte aussi quelque chose, mais en jouant.

Ce document fixe les décisions prises et découpe le projet en phases.
Les stories de chaque phase sont dans [`stories/`](../stories/).

---

## 1. Décisions actées (27/11/2026)

| # | Sujet | Décision |
|---|-------|----------|
| 1 | Périmètre | On garde **tout** : tower defence, numérisation papier, éditeur de dessin numérique, éditeur de niveaux partageable. On y arrive par phases. |
| 1 | Progression des menus | Les menus se complexifient avec le joueur : **Jouer** → **Créer** → **Partager**, débloqués l'un après l'autre. |
| 2 | Dessin et mécanique | **Le dessin est libre et purement cosmétique. Les choix mécaniques se font dans des menus déroulants** (locomotion : pattes, roues, ailes…). On ne « lit » pas le dessin pour en déduire des règles. Des systèmes déjà faits et propres. |
| 3 | Numérisation | Deux voies : **photo libre** (détourage automatique du blanc du papier, de l'extérieur vers l'intérieur, puis retrait manuel des blancs intérieurs) et **feuille modèle** (pour normaliser l'échelle : petit sur le papier = petit sur le visage). |
| 4 | Talismans | Phase 1 : chaque talisman a **une fonction prédéfinie**. Plus tard : talismans **combinatoires** (noyau + cordon de perles, logique de nodes à la Super 1300). Le modèle de données le prévoit dès la phase 1. |
| 5 | Défaite | Un organe détruit **ne termine pas la partie** : son malus reste au maximum (ex. moitié d'écran noire). **Fin de partie seulement quand tous les organes sont détruits.** |
| 6 | Partage et vie privée | La vidéo du visage ne quitte jamais l'appareil. Seul le niveau (règles, dessins, textes) est partagé. |
| — | Règle fondatrice | Un niveau ne peut être partagé que si son créateur l'a **terminé lui-même**. |

---

## 2. Les phases

### Phase 1 — JOUER *(en cours)*

Objectif : une tranche jouable qui prouve que c'est amusant, avec l'architecture prête pour la création.

| Story | Contenu |
|-------|---------|
| [E.0](../stories/E.0.story.md) | Fondations : les maux glissent sur la peau, les mouches tournent autour de la tête, talismans orientés, debug des routes |
| [E.1](../stories/E.1.story.md) | Défaite : on joue jusqu'au dernier organe |
| [E.2](../stories/E.2.story.md) | Archétypes de maux (fourmi, scarabée, mouche) rendus comme des **dessins** |
| [E.3](../stories/E.3.story.md) | Talismans : attaquer, ralentir, repousser, protéger |
| [E.4](../stories/E.4.story.md) | Malus des organes : yeux, bouche, nez |
| [E.5](../stories/E.5.story.md) | Niveaux, vagues, victoire et textes de récit |
| [E.6](../stories/E.6.story.md) | Pouvoir d'organe : le Souffle (bouche) |
| [E.7](../stories/E.7.story.md) | Menu principal Jouer / Créer / Partager |
| [E.8](../stories/E.8.story.md) | Pouvoirs des yeux (Temps suspendu) et du nez (Bourrasque), bulle bonus à attraper avec l'organe du pouvoir *(avancé depuis la phase 4, fait avant E.7)* |

L'ordre des numéros est l'ordre d'implémentation conseillé.
La story **B.3** (modèles GLB) est **abandonnée** : les maux seront des dessins 2D, pas des modèles 3D.

### Phase 2 — CRÉER ses maux

Débloqué après la victoire sur un premier niveau.

- **Numérisation libre** : photo d'une feuille → détourage du blanc depuis les bords → retrait des blancs intérieurs au toucher → image transparente.
- **Feuille modèle** (optionnelle) : normalisation de l'échelle, plusieurs maux par photo (voir § 3).
- **Éditeur de dessin numérique** : pinceau, gomme, couleurs, sur téléphone et tablette. Même sortie que la numérisation, donc même chaîne derrière.
- **Fiche du mal** : dessin + archétype + menus déroulants (locomotion, taille…) + **nom et phrase de récit** (« ce que ce mal représente »).
- **Bestiaire** : collection locale des maux créés, stockée sur l'appareil.

### Phase 3 — CRÉER ses niveaux, puis PARTAGER

- **Éditeur de niveau** : choix des maux du bestiaire, nombre, ordre, rythme des vagues, argent de départ.
- **Récit du niveau** : titre, texte d'ouverture, textes entre les vagues (chapitres), texte de fin révélé à la victoire.
- **Validation** : le niveau est marqué « traversé » quand le créateur le gagne. Toute modification retire la validation.
- **Partager** (débloqué au premier niveau validé). Version 1 sans serveur : un fichier unique (niveau + dessins compressés) à envoyer par messagerie ou AirDrop, puis import. Version 2 : lien court et galerie, avec modération.

### Phase 4 — APPROFONDIR

- **Talismans combinatoires** (voir § 4).
- **Animations personnalisées** dans l'éditeur numérique (images clés dessinées).
- **Conseil dynamique** : règles simples qui analysent les vagues (« beaucoup de mouches → un talisman anti-volants ? »). Suggestions facultatives.
- ~~**Pouvoirs des yeux et du nez.**~~ Avancés en phase 1 (E.8).
- **Soins** : régénération lente ou soins pour effacer les malus.
- **Passerelle avec Portrait Augmenté** : réutiliser ses dessins, ou relier un récit à un niveau.

---

## 3. Numérisation papier — pistes pour la phase 2

### Photo libre (sans feuille modèle)

1. **Normaliser l'éclairage** : estimer la couleur du papier par un flou très large, puis diviser l'image par ce fond. Une feuille éclairée de travers redevient uniformément blanche.
2. **Détourer depuis l'extérieur** : remplissage par diffusion (« flood fill ») du blanc à partir des quatre bords, avec une tolérance réglable. Tout ce qui est relié au bord par du blanc disparaît.
3. **Retirer les blancs intérieurs** : le joueur touche une zone blanche fermée (entre deux pattes, dans une boucle) pour l'effacer. Une gomme et un pinceau de restauration servent pour les retouches.
4. **Recadrer** sur le dessin et garder les plus gros morceaux pour éliminer les poussières.
5. **Échelle** : sans repère physique, on ajuste le dessin à la taille de son archétype (une fourmi reste petite, un scarabée plus gros).

### Feuille modèle (normalisation de l'échelle)

Principe : des **repères noirs dans les quatre coins** donnent la taille réelle de la feuille, quelle que soit la distance de la photo. L'application redresse la perspective et sait combien de centimètres mesure le dessin.
**Ce qui est petit sur le papier est petit sur le visage.**

Proposition de mise en page (A4, à tester en atelier) :

```
┌■──────────────────────────────■┐
│  FACE TOWER DEFENCE            │
│  ┌──────┐  « Dessine ton mal   │
│  │visage│    à la taille où tu │
│  │ 1:1  │    le veux sur ton   │
│  │(trait│    visage. »         │
│  │léger)│                      │
│  └──────┘                      │
│  ┌────────┐┌────────┐┌────────┐│
│  │   1    ││   2    ││   3    ││
│  └────────┘└────────┘└────────┘│
│  ┌────────┐┌────────┐┌────────┐│
│  │   4    ││   5    ││   6    ││
│  └────────┘└────────┘└────────┘│
└■──────────────────────────────■┘
```

- **Silhouette de visage à l'échelle 1:1** en trait léger : repère intuitif de taille, sans calcul.
- **Cases numérotées** : un mal par case, donc plusieurs maux en une seule photo (pratique en atelier). Le cadre des cases n'est pas conservé au détourage.
- **Taille min/max par archétype** : on borne le résultat pour qu'un dessin minuscule reste visible et qu'un dessin énorme ne recouvre pas tout le visage.
- La détection des quatre repères et le redressement se font en JavaScript pur (seuil, recherche de 4 carrés sombres, transformation de perspective). Pas besoin d'OpenCV.

Questions ouvertes : échelle exacte (1:1 ou 1:2 ?), taille des cases, impression noir et blanc.

---

## 4. Talismans combinatoires — piste pour la phase 4

Inspiration : talismans à cordon, perles et plumes, et logique de nodes de Super 1300.

```
   ◆  ← noyau : la fonction (attaquer / ralentir / repousser / protéger)
   │
   ●  ← perle : +portée
   ●  ← perle : vise les volants
   ●  ← perle : effet de zone
   ╽
   ❦  ← plume : spécialisation (une seule par talisman)
```

- **Noyau** : la fonction de base, celle des talismans de la phase 1.
- **Perles** : des modificateurs enfilés sur un cordon. Chaque perle a un coût. Plus le cordon est long, plus le talisman est puissant et cher.
- **Plume** : en bout de cordon, une spécialisation forte (ex. « tueur de mouches »). C'est là que le conseil dynamique peut suggérer quelque chose.
- **Le cordon pend vraiment sur le visage**, avec la gravité de l'écran : la puissance d'un talisman se lit à sa longueur.
- **Longueur maximale selon l'emplacement** (front : long, joue : moyen, menton : court) : une contrainte spatiale de plus.
- **Éditeur** : on glisse des perles sur un fil, comme des blocs de nodes.

Modèle de données, prévu dès la phase 1 (E.3) :

```js
{ core: 'ATTACK', beads: [], feather: null, look: { sprite: 'attack-default' } }
```
