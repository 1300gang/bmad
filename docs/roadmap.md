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

### Décisions du 04/12/2026 (lancement de la phase 2)

| # | Sujet | Décision |
|---|-------|----------|
| 7 | Numérisation (révise la 3) | **Une seule voie : la feuille à imprimer.** Une page découpée en **cartes** rangées par groupes (fourmis, scarabées, mouches), l'intérieur des cartes est blanc, **4 QR codes aux 4 coins** pour retrouver la feuille et la redresser. La photo libre et l'éditeur au doigt sont abandonnés pour l'instant. |
| 8 | Appendices | Le joueur dessine le **corps**. Le jeu ajoute et anime autour : **pattes**, **roues**, **chenilles**, **ailes de mouche** stylisées, **pales d'hélicoptère**. **Purement cosmétique.** *Révisé après le premier essai : **pattes** = 4 tubes grossiers avec un coude, en animation procédurale (pieds posés sur la peau, pas par paires diagonales), seule la longueur se règle ; **roues** = en 3D, un cercle qui tourne selon la distance parcourue.* |
| 9 | Fiche du mal | Menus **Déplacement** (au sol / en l'air, via l'appendice) + **Corps** (léger et rapide / lourd et résistant) + **Taille** (petit / moyen / grand). En l'air et lourd = un nouvel archétype, le **frelon**. |
| 10 | Jouer ses maux | **Les deux** : un bouton « Essayer sur mon visage » sur la fiche (niveau d'essai), et les maux marqués « en jeu » remplacent le dessin de leur archétype dans les niveaux. |
| — | Notes pour plus tard | La **taille** viendra de la taille du dessin sur la feuille (comme un dessin d'enfant scanné tel quel). Les **mille-pattes** (plein de pattes ou plein de roues, pratiques pour écrire des mots) arriveront plus tard, avec une nouvelle feuille. |

---

## 2. Les phases

### Phase 1 — JOUER *(terminée)*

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

### Phase 2 — CRÉER ses maux *(terminée sur le banc d'essai, à tester sur téléphone avec une vraie feuille imprimée)*

Débloqué après la victoire sur un premier niveau. Décisions 7 à 10 ci-dessus.

| Story | Contenu |
|-------|---------|
| [F.0](../stories/F.0.story.md) | Bestiaire : modèle d'un mal, stockage sur l'appareil, écran **Créer** |
| [F.1](../stories/F.1.story.md) | Feuille de cartes à imprimer, 4 QR codes aux coins |
| [F.2](../stories/F.2.story.md) | Scanner la feuille : QR codes → redressement → détourage → revue → bestiaire |
| [F.3](../stories/F.3.story.md) | Fiche du mal : Déplacement, Corps, Taille, nom et récit, aperçu animé |
| [F.4](../stories/F.4.story.md) | Appendices animés : 4 pattes procédurales (tubes coudés, pieds posés), roues 3D, chenilles, ailes, hélice |
| [F.5](../stories/F.5.story.md) | Jouer ses maux : essai sur le visage, maux « en jeu » dans les niveaux |

### Phase 3 — CRÉER ses niveaux, puis PARTAGER *(version 1 terminée sur le banc d'essai, à tester sur téléphone, puis entre deux téléphones)*

- **Éditeur de niveau** : choix des maux du bestiaire, nombre, ordre, rythme des vagues, argent de départ.
- **Récit du niveau** : titre, texte d'ouverture, textes entre les vagues (chapitres), texte de fin révélé à la victoire.
- **Validation** : le niveau est marqué « traversé » quand le créateur le gagne. Toute modification retire la validation.
- **Partager** (débloqué au premier niveau validé). Version 1 sans serveur : un fichier unique (niveau + dessins compressés) à envoyer par messagerie ou AirDrop, puis import. Version 2 : lien court et galerie, avec modération.

| Story | Contenu |
|-------|---------|
| [G.0](../stories/G.0.story.md) | Mes niveaux : stockage sur l'appareil (base commune avec le bestiaire), onglets **Mes maux / Mes niveaux** dans Créer |
| [G.1](../stories/G.1.story.md) | Éditeur : vagues (↑ ↓ ⧉ 🗑), groupes (mal, nombre, rythme, attente), or de départ |
| [G.2](../stories/G.2.story.md) | Récit : ouverture, textes entre les vagues, fin révélée à la victoire, signature |
| [G.3](../stories/G.3.story.md) | Traverser son niveau : validation par empreinte, Partager débloqué |
| [G.4](../stories/G.4.story.md) | Partager : un fichier `.ftd.json` (niveau + dessins), feuille de partage du téléphone |
| [G.5](../stories/G.5.story.md) | Niveaux reçus : ouvrir un fichier (vérifié), jouer le niveau d'un proche |

Choix faits en route (à valider) :

- Un niveau créé ou reçu montre **exactement** les maux choisis : les maux « en jeu » (F.5) ne remplacent les dessins que dans les niveaux du jeu.
- La validation garde l'**empreinte** du niveau gagné : tout le niveau, plus l'archétype de chaque mal cité. Changer le corps ou le déplacement d'un mal retire la validation des niveaux où il joue ; un nouveau dessin ou un nouveau nom, non.
- Les textes entre les vagues restent **à leur place** quand on réordonne les vagues.
- **Niveaux reçus dans Jouer**, toujours ouvrables : on peut jouer le niveau d'un proche sans avoir rien débloqué. Leurs maux restent à part du bestiaire. Un niveau reçu ne se renvoie pas (pour l'instant).
- Fichier en **JSON lisible** ; les dessins y sont les PNG du scan (≈ 60 Ko par mal), sans autre compression.

### Phase 4 — APPROFONDIR

#### Décisions du 05/12/2026 (lancement de la phase 4)

| # | Sujet | Décision |
|---|-------|----------|
| 11 | Périmètre | Cette fois : **talismans combinatoires + conseil dynamique**. Le reste de la phase 4 attend (liste ci-dessous). |
| 12 | Où enfiler | **En jeu, sur un talisman posé**, avec l'or de la partie (comme une amélioration de tour). La longueur max dépend de l'emplacement. |

Talismans combinatoires et conseil *(version 1 terminée, testée sur téléphone)* :

| Story | Contenu |
|-------|---------|
| [H.0](../stories/H.0.story.md) | Perles et plumes : 5 perles (Ambre, Grenat, Jade, Azur, Onyx), 2 plumes par talisman, prix, longueur selon l'emplacement |
| [H.1](../stories/H.1.story.md) | Le cordon qui pend vers le bas de l'écran, sur la peau, et se balance |
| [H.2](../stories/H.2.story.md) | Enfiler en jeu : toucher un talisman posé ouvre son fil (avant → après, Enfiler) ; une bulle « Touche-moi » le montre la première fois |
| [H.3](../stories/H.3.story.md) | Conseil dynamique : une suggestion facultative d'après la vague à venir et les organes |

Choix faits en route (à valider) :

- **Noms** des perles (pierres) et des plumes (oiseaux), provisoires comme ceux des talismans.
- Prix : une perle = 35 % du prix du talisman, **+35 % par perle déjà enfilée** (Épine : 35, 45, 60, 70g) ; une plume = 80 %. Longueur : front 4, joue 3, menton 2. Réglé après un essai où les perles coûtaient trop cher pour ce qu'elles donnaient.
- **Pas de revente ni de retrait** : un fil est définitif (pour l'instant).
- Le fil **ne met pas le jeu en pause**, comme le placement.
- Les portées du fil sont affichées **en cm** (largeur du visage ≈ 14 cm), plus parlant que les unités du jeu.
- Le conseil passe en premier un **organe faible** (sous 50 %), puis volants, carapaces, nuée, fourmis. Un seul à la fois, en préparation seulement.
- Le Paon brûle les maux au contact d'un organe couvert **même bouclier vide**.
- L'éditeur « on glisse des perles sur un fil » est ici un choix au doigt + **Enfiler** (pas de glisser-déposer).

Encore à faire dans la phase 4 :

- **Animations personnalisées** (images clés dessinées) — l'éditeur numérique étant abandonné (décision 7), par la feuille : une carte double = 2 images.
- **Soins** : régénération lente ou soins pour effacer les malus.
- **Passerelle avec Portrait Augmenté** : réutiliser ses dessins (l'Atelier AR exporte des PNG détourés), ou relier un récit à un niveau.
- **Taille venue du papier** : la taille du dessin sur la carte donne sa taille sur le visage (la feuille est déjà à l'échelle, voir § 3).
- **Mille-pattes** : plein de pattes ou plein de roues, un corps long sur lequel on peut écrire des mots ; nouvelle feuille (nouvelle mise en page, mêmes QR codes).
- ~~**Pouvoirs des yeux et du nez.**~~ Avancés en phase 1 (E.8).

---

## 3. Numérisation papier — la feuille de cartes (phase 2)

> Décision 7 (04/12/2026). La photo libre et la feuille à silhouette de visage
> envisagées le 27/11 sont abandonnées pour l'instant.

```
┌▣──────────────────────────────▣┐   ▣ = QR code « FTD1:A:TL », « …:TR », « …:BL », « …:BR »
│  FACE TOWER DEFENCE            │       (version de la feuille + coin)
│  Dessine le corps, tête en haut│
│  ↑. Le jeu ajoute les pattes…  │
│ FOURMIS                        │
│ ┌──────┐ ┌──────┐ ┌──────┐     │   cartes à l'intérieur blanc, cadre fin :
│ └──────┘ └──────┘ └──────┘     │   un mal par carte
│ SCARABÉES                      │
│ ┌─────────┐ ┌─────────┐        │   cartes plus grandes : un scarabée est
│ └─────────┘ └─────────┘        │   plus gros qu'une fourmi
│ MOUCHES                        │
│ ┌──────┐ ┌──────┐ ┌──────┐     │
│ └──────┘ └──────┘ └──────┘     │
└▣──────────────────────────────▣┘
```

- **QR codes** : chacun dit la version de la mise en page (`A`) et son coin. Il en faut au moins 3 sur la photo ; leurs 4 coins donnent jusqu'à 16 points pour redresser la perspective (homographie), quelle que soit l'orientation de la photo.
- **Le groupe donne l'archétype de départ** (fourmi, scarabée, mouche) ; la fiche du mal permet d'en changer.
- **Détourage par carte** : éclairage égalisé (fond du papier estimé par blocs), encre = sombre ou colorée, blanc relié au bord de la carte retiré, blancs fermés gardés (remplissage du corps), poussières retirées, recadrage. En revue, toucher un blanc fermé l'enlève (entre deux traits).
- **Échelle** : les cartes sont à une échelle fixe du visage, ce qui permettra plus tard de garder la taille du dessin (note « taille venue du papier »).
- Le tout en JavaScript dans le navigateur : [jsQR](https://github.com/cozmo/jsQR) pour lire les QR codes, le reste (homographie, détourage) écrit à la main.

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
- **Éditeur** : on glisse des perles sur un fil, comme des blocs de nodes. *(H.2 : choix au doigt puis « Enfiler », en jeu.)*

Modèle de données, prévu dès la phase 1 (E.3) :

```js
{ core: 'ATTACK', beads: [], feather: null, look: { sprite: 'attack-default' } }
```
