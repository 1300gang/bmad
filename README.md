# BMAD — Face Tower Defense

> Un tower defense en réalité augmentée qui se joue sur ton propre visage.  
> Défends tes organes vitaux (yeux, nez, bouche) contre des vagues d'ennemis  
> qui rampent sur ta peau ou spiralent dans les airs.

---

## Table des matières

1. [Présentation](#présentation)
2. [Lancer le jeu](#lancer-le-jeu)
3. [Comment jouer](#comment-jouer)
4. [Équilibrage — balance.js](#équilibrage--balancejs)
5. [Niveaux](#niveaux)
6. [Architecture des fichiers](#architecture-des-fichiers)
7. [Mode Debug](#mode-debug)
8. [Stories implémentées](#stories-implémentées)
9. [Stack technique](#stack-technique)
10. [Limitations connues](#limitations-connues)

---

## Présentation

BMAD utilise **MindAR** (face tracking via MediaPipe) et **Three.js** pour ancrer
un jeu de tower defense directement sur le maillage de ton visage capturé par la
caméra frontale.

- Les **maux** (fourmi, scarabée, mouche) sont des **dessins** qui apparaissent sur les bords
  du crâne : les rampants glissent sur ta peau, les mouches tournent autour de ta tête.
- Tu **poses des talismans**, des bijoux de visage, sur 13 emplacements symétriques
  du front, des joues et du menton : l'**Épine** attaque, l'**Ancre** ralentit,
  l'**Éventail** repousse, l'**Égide** met un bouclier sur les organes proches.
- Chaque **organe** (œil gauche, œil droit, nez, bouche) a des HP indépendants.
  Un organe détruit s'éteint, mais la partie continue : les ennemis se rabattent
  sur les organes restants. **Game Over** quand les 4 organes sont détruits.
- Chaque organe abîmé a son **malus** : vue floue puis noire du côté de l'œil touché,
  nuage nauséabond sous la bouche, cascade de sang du nez où les rampants glissent plus vite.

---

## Lancer le jeu

Le projet est en **HTML/CSS/JS pur**, sans build tool ni npm.  
Il utilise un `importmap` CDN pour Three.js et MindAR.

### Prérequis

- Un navigateur récent (Chrome / Safari iOS recommandé)
- **HTTPS ou localhost** — la caméra est bloquée sur HTTP non-local

### Serveur local rapide

```bash
# Python 3
python3 -m http.server 8080

# Node.js (npx)
npx serve .

# VS Code : extension "Live Server" (clic droit → Open with Live Server)
```

Puis ouvre `http://localhost:8080` dans ton navigateur.

### Sur mobile (recommandé)

1. Lance le serveur sur ton ordinateur
2. Connecte ton téléphone au même réseau Wi-Fi
3. Ouvre `http://<IP-de-ton-ordi>:8080`  
   (ou utilise `ngrok` pour un tunnel HTTPS)

---

## Comment jouer

### Menu (E.7)

L'accueil propose trois entrées, qui s'ouvrent au fil du jeu :

| Entrée | Quand | Ce qu'elle fait |
|--------|-------|-----------------|
| ▶ **Jouer** | Toujours | Liste des niveaux. Le premier est ouvert ; chacun se débloque en gagnant le précédent (✓ = gagné, 🔒 = verrouillé, avec la condition) |
| ✏️ **Créer** | Après la première victoire | Deux onglets. **🐜 Mes maux** (bestiaire) : imprime la feuille, dessine tes maux, scanne-la, règle chaque mal et essaie-le sur ton visage ([Créer ses maux](#créer-ses-maux-phase-2)). **📜 Mes niveaux** : compose des vagues avec tes maux, écris le récit, traverse le niveau sur ton visage ([Créer ses niveaux](#créer-ses-niveaux-phase-3)) |
| 📤 **Partager** | Après avoir traversé (gagné) un niveau que tu as créé | Envoie un niveau traversé dans un fichier, ouvre un niveau reçu ([Partager](#partager-phase-3)) |

Dans **Jouer**, sous les niveaux du jeu : **Niveaux reçus** et **📥 Ouvrir un niveau reçu**, toujours
disponibles (on peut jouer le niveau d'un proche sans avoir rien débloqué).

- La caméra n'est demandée qu'au **lancement d'un niveau**, jamais dans le menu.
  « La caméra reste sur ton appareil. Rien n'est filmé ni envoyé. »
- La progression est **sauvegardée sur l'appareil** (`localStorage`, clé `ftd.progress.v1`) et survit à un
  rechargement. En navigation privée, le jeu marche quand même, sans sauvegarde (une ligne le signale).
- Pour tester : `index.html?unlock=all` déverrouille tout, sans rien écrire. Pour repartir de zéro :
  `localStorage.removeItem('ftd.progress.v1')` dans la console.

### Démarrage

1. **Jouer** → choisis un **niveau** → autorise la caméra
2. Pointe la caméra vers ton visage jusqu'à ce que MindAR détecte le maillage
3. Lis le texte d'ouverture, puis **Continuer**
4. **Préparation** : pose tes talismans (la composition de la vague est affichée), puis **▶ Lancer la vague**.
   Le bouton attend que ton visage soit détecté (« Montre ton visage… »)
5. Vague terminée (tous ses maux apparus et éliminés) : bonus d'or, parfois un texte de chapitre, puis nouvelle préparation
6. **Victoire** après la dernière vague s'il te reste au moins un organe : texte de fin, les organes sauvés,
   et ce que la victoire débloque (niveau suivant, Créer).
   **Niveau suivant** et **Rejouer** repartent tout de suite, sans recharger la page : la caméra reste allumée.
   **Menu** revient à l'accueil et coupe la caméra. Mêmes boutons **Rejouer** / **Menu** après une défaite.

### Poser un talisman

| Action | Description |
|--------|-------------|
| Tap **Épine / Ancre / Éventail / Égide** | Entre en mode placement |
| Tap ton visage | Sélectionne l'emplacement le plus proche |
| **✓ Poser** | Confirme et dépense l'or |
| **✕** | Annule |

- Les emplacements libres (points bleus) s'affichent en mode placement
- L'aperçu dessine la **portée sur la peau**. Pour l'Égide, les organes protégés depuis
  cet emplacement s'entourent de perles fantômes et sont nommés dans la barre
- Si tu n'as pas assez d'or, les boutons sont grisés automatiquement

### Perles et plumes (phase 4, H.0 – H.3)

Touche un talisman **déjà posé** (hors mode placement) : son **fil** s'ouvre en bas de l'écran.
Le jeu continue pendant ce temps, comme pour poser un talisman. Tant que tu n'as jamais ouvert de fil,
une bulle **« 💎 Touche-moi : perles et plume »** flotte au-dessus du dernier talisman posé (la toucher ouvre
son fil) ; elle ne revient plus ensuite (mémorisé, `ftd.thread.learned`).

| Action | Description |
|--------|-------------|
| Tap un talisman posé | Ouvre son fil : il s'allume, sa portée se dessine sur la peau |
| Tap une perle / une plume | La choisit : les chiffres montrent avant → après, la nouvelle portée apparaît sur la peau |
| **Enfiler · 35g** / **Attacher la plume** | Paie et l'ajoute au cordon |
| **✕**, ou tap ailleurs sur le visage | Ferme le fil |

- Le **cordon pend sous le bijou, vers le bas de l'écran**, et se balance quand on penche la tête.
  Sa longueur dit la puissance du talisman.
- **Longueur maximale** : front 4 perles, joue 3, menton 2. Une seule plume, au bout.
- **Prix** : une perle coûte 35 % du prix du talisman, +35 % par perle déjà enfilée (Épine : 35, 45, 60, 70g) ;
  une plume, 80 % du prix du talisman. Ni revente ni retrait pour l'instant.

| Perle | Effet | Sur |
|-------|-------|-----|
| **Ambre** | +15 % de portée | les 4 |
| **Grenat** | +35 % de puissance (dégâts, ralentissement, recul, bouclier) | les 4 |
| **Jade** | +25 % de cadence (tirs, impulsions, recharge du bouclier) | Épine, Éventail, Égide |
| **Azur** | +50 % contre ce qui vole ; l'Épine le vise d'abord | Épine, Ancre, Éventail |
| **Onyx** | les tirs éclatent : 40 % des dégâts aux maux autour de l'impact | Épine |

| Talisman | Plume | Effet |
|----------|-------|-------|
| Épine | **Faucon** | ne vise que ce qui vole : tirs ×2, portée +30 %, dégâts ×1,5 |
| Épine | **Pic** | dégâts ×3, tirs ÷2 : perce les carapaces |
| Ancre | **Chouette** | presque à l'arrêt (−85 %), portée −25 % |
| Ancre | **Héron** | portée ×1,6, ralentit moins |
| Éventail | **Hirondelle** | impulsions 2× plus fréquentes, recul −30 % |
| Éventail | **Aigle** | recul ×2, dégâts ×3, impulsions plus rares |
| Égide | **Cygne** | bouclier ×2, recharge 2× plus lente |
| Égide | **Paon** | les maux qui mordent un organe protégé brûlent (6 PV/s, teinte orangée) |

Les perles d'un même type s'additionnent, la plume s'applique ensuite. Les portées du fil sont en cm
(largeur du visage ≈ 14 cm).

**Conseil (H.3)** : pendant la préparation, une bulle 💡 au-dessus de la vague à venir propose une perle,
une plume ou un talisman d'après la vague (volants, scarabées, nuée, fourmis) et tes organes
(« Ton nez est à 23 % : pose une Égide à côté ? »). La toucher ouvre le fil du bon talisman, l'objet déjà choisi.
✕ l'écarte pour cette vague ; le bouton **💡** du HUD coupe ou rallume les conseils (mémorisé).
Règles dans `src/config/advice.js`.

### HUD

| Élément | Description |
|---------|-------------|
| 💰 `Xg` | Or disponible |
| Vague `N/T` | Vague courante sur le total du niveau (bordure rose pendant la préparation) |
| ▶ Lancer la vague | Préparation seulement : lance la vague suivante |
| 🐢 ────── 🐇 | Slider vitesse des ennemis (×0.1 → ×2.0) |
| ⏸ | Pause / Reprise |
| 🔊 / 🔇 | Son on/off |
| `-- fps` | Compteur de performances |
| Barres 👁👃👄 | HP des organes (vert → orange → rouge). En rose : l'organe dont le pouvoir est prêt (E.8) |
| ✨ ───── | Jauge des pouvoirs (E.6, E.8) ; ✨ devient l'icône du pouvoir attrapé |
| Bulle ✨ | Bonus à toucher avec un organe quand la jauge est pleine (E.8) |

### Ennemis

| Archétype | Comportement | Danger |
|-----------|-------------|--------|
| **ANT** — Fourmi 🔴 | Glisse sur la peau vers un organe, trottine | Rapide, en nombre |
| **BEETLE** — Scarabée 🟣 | Glisse lentement, très résistant, se balance | Prend du DPS soutenu |
| **FLY** — Mouche 🔵 | Spirale autour de la tête, accélère en approchant | Priorité : la descendre avant qu'elle touche |
| **HORNET** — Frelon 🟠 | Comme la mouche, plus lent et plus résistant | N'existe que par les maux du joueur (en l'air + lourd) |

Chaque mau est un **dessin** (image transparente) posé sur un archétype : l'archétype donne
le comportement et l'animation, le dessin est purement cosmétique. Dessins par défaut dans
`assets/maux/` ; archétypes dans `src/config/archetypes.js`, modèle de données dans `src/config/maux.js`.

**Rendu des rampants** : touche **B** ou bouton **🪧** du HUD (choix mémorisé sur l'appareil).

| Rendu | Description |
|-------|-------------|
| **Face caméra** (défaut, 🪧 allumé) | Le dessin fait toujours face à la caméra, sa tête tournée vers le sens de marche à l'écran. Il est décollé d'une demi-taille au-dessus de la peau : on le voit arriver sur les bords du visage |
| **À plat** | Le dessin est posé sur la peau comme un autocollant. Plus « collé », mais vu par la tranche sur les bords du visage |

Les mouches sont toujours face caméra. Réglages dans `DRAWING_STYLE` (`src/config/archetypes.js`).

### Créer ses maux (phase 2)

Tout se passe sur l'appareil : la photo est traitée dans le navigateur et n'est pas gardée,
les maux sont rangés dans le **bestiaire** (IndexedDB, base `ftd`).

1. **🖨 Imprimer la feuille** (`feuille.html`) : une page A4 en **cartes** rangées par groupes
   (3 fourmis, 2 scarabées, 3 mouches), **4 QR codes aux coins**. Imprimable en noir et blanc.
2. **Dessine le corps** de chaque mal dans une carte, **la tête en haut**, sans toucher le cadre.
   Colorie bien : un contour fermé garde son intérieur blanc, un gribouillis ouvert est détouré au trait.
   Le jeu ajoute les pattes, les roues ou les ailes.
3. **📷 Scanner une feuille** : une photo de la feuille entière (au moins 3 QR codes visibles, n'importe
   quel sens). Le jeu la redresse, découpe les cartes, détoure les dessins et ignore les cartes vides.
4. **Revue** : garde ou écarte chaque dessin ; toucher un dessin l'agrandit, toucher un **blanc fermé**
   (entre deux traits) l'enlève, avec Annuler. **Ajouter au bestiaire** : « Fourmi 1 », « Scarabée 1 »…
5. **Fiche du mal** (toucher un mal du bestiaire) : aperçu animé, nom, « ce que ce mal représente », et :

| Menu | Choix | Effet |
|------|-------|-------|
| Déplacement | *Au sol* : Pattes, Roues, Chenilles, Rien d'ajouté · *En l'air* : Ailes de mouche, Hélice, Rien d'ajouté | Au sol / en l'air ; l'appendice est cosmétique |
| Corps | Léger et rapide · Lourd et résistant | Avec le déplacement, donne l'archétype : fourmi, scarabée, mouche, frelon |
| Taille | Petit · Moyen · Grand | × 0,8 / × 1 / × 1,25 sur la taille de l'archétype (apparence) |
| Pattes | Courtes · Moyennes · Longues | Longueur des 4 pattes (si Déplacement = Pattes) |

6. **▶ Essayer sur mon visage** : un niveau d'essai de 2 vagues avec ce mal seul (hors progression),
   puis retour à sa fiche. **En jeu** (coché par défaut) : dans les niveaux, le mal remplace le dessin de
   son archétype (tiré au hasard parmi tes maux en jeu, à chaque apparition) ; les règles ne changent pas.

**Pattes et roues en 3D** — **pattes** : 4 tubes épais avec un coude (`src/entities/LegRig.js`). Les pieds restent
posés sur la peau ; quand le corps s'en éloigne, une paire diagonale fait un pas en arc pendant que
l'autre reste posée (trot). Genoux vers l'extérieur et vers le haut (IK à 2 os), patte étirée comme
un tuyau si le pied est trop loin, corps qui se soulève à chaque pas, piétinement sur l'organe attaqué.
**Roues** (`src/entities/WheelRig.js`) : 4 cercles épais avec une croix de rayons, qui tournent selon
la distance parcourue (à l'envers quand le mal recule, patinage sur l'organe attaqué) et se tournent
vers la caméra pour qu'on voie toujours le cercle. Couleur = encre du dessin. Toutes les pattes et
roues de tous les maux sont dessinées en 4 appels (instances, `src/entities/Rigs.js`). Chenilles,
ailes et hélice sont des images animées composées autour du dessin (`src/core/MauLook.js`).

### Créer ses niveaux (phase 3)

**Créer → 📜 Mes niveaux → ＋ Nouveau niveau.** L'éditeur se lit comme le niveau se joue :

```
Titre · Signature (facultatif) · Or de départ (− / +, de 100 à 2000 : « de quoi poser 4 Épines »)
📖 Ouverture                      ← lu avant la première vague
┌ Vague 1 · 9 maux   ↑ ↓ ⧉ 🗑 ┐
│ [dessin] Mal ▾     ✕         │   un groupe = un mal, son nombre (− ×5 +),
│ − ×5 +  Rythme ▾  Attente ▾  │   son rythme et l'attente avant lui ;
│ ＋ Ajouter des maux…          │   les groupes passent l'un après l'autre
└──────────────────────────────┘
📖 Entre la vague 1 et la vague 2 ← un chapitre (facultatif)
┌ Vague 2 … ┐
＋ Ajouter une vague
🏁 Fin · révélée à la victoire
```

- **Mal** : tes maux du bestiaire, puis les maux du jeu (fourmi, scarabée, mouche, frelon). Un niveau créé
  montre **exactement** les maux choisis (les maux « en jeu » ne s'en mêlent pas, ils ne remplacent les
  dessins que dans les niveaux du jeu).
- **Rythme** : très lent (2,5 s entre deux maux), lent (1,6 s), normal (1 s), rapide (0,6 s), nuée (0,35 s).
  **Attente avant** : aucune, 1, 2, 4 ou 8 s.
- Bornes : 20 vagues, 8 groupes par vague, 50 maux par groupe. Tout est enregistré tout de suite.
- **↑ ↓** réordonnent les vagues : les textes restent à leur place (c'est le texte « entre la 2ᵉ et la
  3ᵉ vague »). **🗑** retire la vague et le texte qui la précède (la confirmation le cite s'il n'est pas vide).
- **▶ Traverser mon niveau** : joué sur le visage, hors progression, puis retour à l'éditeur.
  **Gagné, il est « traversé »** (✓) et peut être partagé. **Toute modification retire la validation**
  (titre, textes, vagues, or, ou un mal du niveau qui change de corps ou de déplacement dans sa fiche ;
  un nouveau dessin ou un nouveau nom ne la retire pas). Le premier niveau traversé débloque Partager.
- Supprimer un mal du bestiaire qui sert dans un niveau : un mal du jeu du même archétype prend sa place.

### Partager (phase 3)

- **📤 Partager** liste tes niveaux : les traversés ont **Envoyer**, les autres sont grisés (« à traverser
  d'abord », toucher ouvre l'éditeur). Un niveau traversé a aussi **📤 Envoyer ce niveau** dans l'éditeur.
- **Envoyer** fabrique un fichier `titre-du-niveau.ftd.json` (≈ 60 Ko par mal dessiné) : le niveau et les
  maux du bestiaire qu'il cite (dessin, nom, phrase, réglages). Rien d'autre : ni la progression, ni
  l'image du visage. Sur téléphone, la feuille de partage s'ouvre (Messages, AirDrop, mail) ; sur
  ordinateur, le fichier est téléchargé.
- **📥 Ouvrir un niveau reçu** (Jouer ou Partager) : le fichier est vérifié (format, bornes, dessins lisibles),
  le niveau rangé dans **Niveaux reçus** avec ses maux, **à part du bestiaire**. Toucher pour jouer (hors
  progression, ✓ une fois gagné), 🗑 pour le retirer. Le même fichier ouvert deux fois ne fait pas de doublon.

Format du fichier :

```js
{
  ftd: 'level', version: 1,
  level: { … },                        // le niveau, format ci-dessous (section Niveaux)
  maux: [ { id, options, drawing, name, story } ],   // drawing = PNG en data URL
  sent: '2026-12-04',
}
```

### Talismans (E.3)

Des bijoux plats posés sur la peau, or ou ivoire, avec une perle centrale à la couleur
de leur fonction. Coûts du preset NORMAL.

| Talisman | Bijou | Coût | Fonction | Ce qu'on voit |
|----------|-------|------|----------|---------------|
| **Épine** (attaquer) | étoile d'or | 100g | Tire sur le mau le plus proche à portée | Projectile doré, le bijou s'illumine |
| **Ancre** (ralentir) | ondes ivoire | 120g | Les maux dans l'aura vont 2× moins vite (pas de cumul entre Ancres) | Aura bleue sur la peau, maux teintés de bleu |
| **Éventail** (repousser) | éventail d'or | 140g | Toutes les 2,5 s, repousse les maux à portée loin de leur organe (+2 dégâts) | Onde qui s'étend sur la peau |
| **Égide** (protéger) | bouclier ivoire | 150g | Bouclier de 15 PV sur les organes à portée, qui encaisse avant les PV et se recharge (1 PV/s après 3 s sans coup). Pas de cumul : l'Égide la plus forte gagne | Couronne de 12 perles autour de l'organe (perles allumées = bouclier restant) + fine barre sous la barre de vie |

Les noms sont provisoires. Règles dans `src/config/talismans.js` + `balance.js`, apparence dans
`src/entities/TalismanLook.js`. Un talisman posé suit le modèle `{ core, beads: [], feather: null, look }` :
H.0 y enfile des perles et une plume (voir « Perles et plumes » plus haut), `talismanRules()` calcule
les règles effectives.

### Malus des organes (E.4)

Rien au-dessus de 60 % des PV, puis l'effet monte jusqu'à 0 PV. Un organe détruit garde
son effet maximal jusqu'à la fin de la partie. Les effets changent en douceur.

| Organe | 60–31 % | 30–1 % | Détruit |
|--------|---------|--------|---------|
| **Œil** (sur le visage, moitié du côté de l'œil) | flou léger | flou fort + tache sombre qui part de l'œil | tout ce côté de la vue est noir (grand panneau accroché au visage), talismans et maux compris. Deux yeux détruits = écran noir |
| **Bouche** (sur le visage) | petit nuage vert | nuage qui grossit et monte | bas du visage masqué (bouche, menton, talismans du menton) |
| **Nez** (sur le visage, style dessin animé) | une cascade de la narine jusqu'à la lèvre | deux cascades qui passent sur les lèvres et descendent au menton | deux cascades complètes, des gouttes tombent du menton |

Les effets des yeux suivent la tête : on ne peut pas y échapper en se déplaçant. La tache est
peinte sur le maillage du visage de MindAR, le noir d'un œil détruit est un grand panneau posé de
face sur le visage, le flou est une ellipse qui suit la moitié du visage.
**Toboggan** : un rampant qui marche dans la coulée du nez va 1,8× plus vite vers son organe.
Le HUD reste au-dessus. Si le flou fait tomber les FPS sous 20, il est coupé
et remplacé par un voile gris (toast). Réglages : `organFx` dans `balance.js`, code dans
`src/systems/OrganFxSystem.js`.

### Pouvoirs des organes (E.6, E.8)

**Une seule jauge** pour trois pouvoirs : chaque mau éliminé par un talisman remplit la fine barre rose
✨ sous les barres de vie (10 éliminations). Les victimes des pouvoirs ne comptent pas.

**Jauge pleine → la bulle bonus** : pendant une vague, une bulle ✨ apparaît à l'écran et se balade
doucement (son + toast « Bonus ! »). **Touche-la avec un organe** en bougeant la tête : l'organe qui
entre dans la bulle donne son pouvoir. Bouche = Souffle, un œil = Temps suspendu, nez = Bourrasque.
- Elle apparaît loin du visage et **s'écarte des organes** qui s'approchent lentement : sans bouger
  vraiment la tête, impossible de l'attraper par hasard. Elle reste au milieu de l'écran, à l'écart
  du HUD et des talismans.
- Quand un organe s'en approche, elle montre l'icône de son pouvoir et s'agite : on sait ce qu'on va
  attraper. Elle ne s'attrape pas pendant ses 0,6 premières secondes.
- Attrapée : éclat, l'icône du pouvoir file vers la jauge, l'organe (les deux yeux pour le Temps
  suspendu) passe en rose, un toast dit le geste à faire.
- Hors vague (préparation, récit, pause), elle disparaît et revient ailleurs à la vague suivante,
  la charge est gardée.

**Pouvoir attrapé** : seul son geste est écouté, pendant une vague. Après le tir, la jauge repart
de zéro et la prochaine bulle se rattrape avec l'organe de son choix :

| Organe | Pouvoir | Geste | Effet |
|--------|---------|-------|-------|
| 👄 Bouche | 💨 **le Souffle** | Viser avec la tête (viseur fixe au centre), puis **ouvrir grand la bouche** ≈ 0,15 s | 25 dégâts et un recul pour tous les maux dans le cercle, mouches comprises (pas ceux derrière la tête) |
| 👁 Yeux | ⏳ **le Temps suspendu** | **Fermer les deux yeux** ≈ 0,6 s (un clignement ne suffit pas) | Tous les maux **figés 5 s** : ils ne bougent plus, ne mordent plus, aucun nouveau n'apparaît. Les talismans continuent de tirer |
| 👃 Nez | 🌬️ **la Bourrasque** | **Tourner la tête** franchement à gauche ou à droite (≈ 25°) | Les maux de la moitié du visage **du côté où tu regardes** glissent vers ce côté (vers l'oreille), les mouches sont soufflées ; 5 dégâts |

Retours :
- **Souffle** : le disque du viseur grandit avec l'ouverture de la bouche (plein = seuil atteint) ;
  au tir, onde sur la peau et à l'écran, petite secousse, son.
- **Temps suspendu** : un son cristallin au déclenchement (tu as les yeux fermés : rouvre-les en
  l'entendant), maux bleu glacé, voile bleuté et compte à rebours en bas ; petit son quand le temps reprend.
- **Bourrasque** : en bas, `◀ 2  Tourne la tête  5 ▶` donne le nombre de maux de chaque côté et la
  flèche s'allume quand tu tournes ; au tir, traînées de vent vers ce côté, secousse, son.
  Seule une moitié du visage est soufflée : pousser l'autre enverrait ses maux sur le nez et les yeux.

Parler, cligner des yeux ou bouger un peu la tête ne déclenche rien : seuils avec hystérésis et temps
de maintien. Après avoir attrapé la bulle, il faut d'abord revenir au repos (tête tournée pour
l'attraper, bouche déjà ouverte…). Pas de pouvoir pendant la préparation ni en pause.

**Organe détruit = son pouvoir est perdu** (les yeux : quand les deux sont détruits), il ne peut plus
attraper la bulle. Si c'était le pouvoir attrapé, la bulle repart (« La bulle repart : attrape-la avec
un autre organe »), la charge est gardée.

Mesures (la console dit laquelle est utilisée) : blendshapes de MediaPipe fournis par MindAR
(`jawOpen`, `eyeBlinkLeft` / `eyeBlinkRight`), ou à défaut les landmarks (écart des lèvres, ouverture
des paupières). La rotation de la tête vient de la matrice du visage.
Code : `src/systems/OrganPowerSystem.js`, réglages : `powers` dans `balance.js`.

---

## Équilibrage — balance.js

> **C'est le seul fichier à modifier pour équilibrer ou créer des variantes du jeu.**

### Localisation

```
src/config/balance.js
```

### Changer de preset

Modifie **une seule ligne** tout en bas du fichier :

```js
// Choix du preset actif :
export const BALANCE = EASY;    // ← mode facile
export const BALANCE = NORMAL;  // ← mode normal (défaut)
export const BALANCE = HARD;    // ← mode difficile
```

### Créer ta propre version

Copie `NORMAL`, renomme-la, ajuste les valeurs :

```js
const MA_VERSION = {
  waveBonus: 50,
  enemyDamagePerSecond: 3,

  enemies: {
    ANT:    { hp: 25, speed: 0.04, bounty: 10 },
    BEETLE: { hp: 60, speed: 0.022, bounty: 28 },
    FLY:    { hp: 12, speed: 0.055, bounty: 16,
               orbitStartRadius: 0.21, spiralRate: 0.007 },
  },

  organs: {
    LEFT_EYE:  { hp: 35, maxHp: 35, damageRadius: 0.08 },
    RIGHT_EYE: { hp: 35, maxHp: 35, damageRadius: 0.08 },
    NOSE:      { hp: 45, maxHp: 45, damageRadius: 0.07 },
    MOUTH:     { hp: 40, maxHp: 40, damageRadius: 0.08 },
  },

  talismans: {
    ATTACK:  { cost: 90,  range: 0.16, damage: 11, fireRate: 1.1 },
    SLOW:    { cost: 110, range: 0.15, slowFactor: 0.45 },
    PUSH:    { cost: 130, range: 0.13, pushDistance: 0.07, pushInterval: 2.2, damage: 2 },
    PROTECT: { cost: 140, range: 0.25, shield: 18, shieldRegen: 1.2, regenDelay: 3 },
  },
};

export const BALANCE = MA_VERSION;
```

### Référence des paramètres

#### Économie

| Paramètre | Type | Description |
|-----------|------|-------------|
| `waveBonus` | number | Or gagné à la fin de chaque vague, sauf la dernière |
| `enemyDamagePerSecond` | number | DPS infligé à un organe par chaque ennemi au contact |

#### Maux (ANT / BEETLE)

| Paramètre | Unité | Description |
|-----------|-------|-------------|
| `hp` | points | Points de vie |
| `speed` | u/s | Vitesse de déplacement (unités face anchor / seconde). 0.035 ≈ lent, 0.08 ≈ rapide |
| `bounty` | or | Or gagné quand l'ennemi est tué |

#### Mouche FLY (paramètres supplémentaires)

| Paramètre | Unité | Description |
|-----------|-------|-------------|
| `orbitStartRadius` | u | Altitude de départ au-dessus de la peau. 0.20 = près du visage, 0.30 = plus loin |
| `spiralRate` | u/s | Vitesse de descente de la spirale. 0.004 = lent (~28s), 0.012 = rapide (~10s) |

#### Organes

| Paramètre | Description |
|-----------|-------------|
| `hp` / `maxHp` | Points de vie (mettre la même valeur pour les deux) |
| `damageRadius` | Distance à laquelle un ennemi inflige des dégâts (u). Plus grand = zone de danger plus large |

#### Talismans

Unités : la largeur du visage vaut environ 1.

| Talisman | Paramètre | Description |
|----------|-----------|-------------|
| tous | `cost` | Coût en or |
| tous | `range` | Portée (u). 0.12 ≈ petite, 0.18 ≈ grande. L'Épine porte plus loin que les autres (0.225 en NORMAL) |
| ATTACK | `damage`, `fireRate` | Dégâts par tir, tirs par seconde |
| SLOW | `slowFactor` | Vitesse des maux dans l'aura (0.5 = moitié) |
| PUSH | `pushDistance`, `pushInterval`, `damage` | Recul (u), secondes entre deux impulsions, dégâts par impulsion |
| PROTECT | `range` | Distance talisman → organe protégé. Depuis le milieu de la joue : œil ≈ 0.18, nez ≈ 0.18, bouche ≈ 0.25. Depuis le menton : bouche ≈ 0.23. Le front est à plus de 0.39 de tout organe |
| PROTECT | `shield`, `shieldRegen`, `regenDelay` | PV du bouclier, recharge par seconde, secondes sans coup avant la recharge |

#### Perles et plumes (`beads`, commun aux 3 presets, H.0)

| Paramètre | Description |
|-----------|-------------|
| `beadShare`, `beadGrowth` | Prix d'une perle = `beadShare` × prix du talisman × (1 + `beadGrowth` × perles déjà enfilées) |
| `featherShare` | Prix d'une plume = `featherShare` × prix du talisman |
| `capacity` | Perles max par zone : `forehead`, `cheek`, `chin` (la plume ne compte pas) |
| `REACH.range`, `FORCE.power`, `QUICK.pace`, `SKY.air` | Bonus par perle (0.15 = +15 %) |
| `SPLASH.radius`, `SPLASH.share` | Rayon des éclats de l'Onyx (u), part des dégâts par perle |
| `slowMax` | Ralentissement maximal (0.92 = jamais d'arrêt complet) |
| `FALCON` … `PEACOCK` | Multiplicateurs de chaque plume ; `PEACOCK.burn` = PV/s de brûlure |

#### Malus des organes (`organFx`, commun aux 3 presets)

| Paramètre | Description |
|-----------|-------------|
| `smoothing` | Vitesse à laquelle les effets rejoignent les PV (1/s). Plus grand = plus sec |
| `*.start` | Part des PV sous laquelle l'effet commence (0.6 = 60 %) |
| `eyes.blurMax` | Flou maximal (px). Coûteux sur les vieux téléphones |
| `eyes.spotStart`, `eyes.spotMax` | PV où la tache sombre apparaît, rayon max (part de la largeur du visage) |
| `eyes.deadOpacity` | Noirceur du côté de la vue d'un œil détruit |
| `mouth.color`, `mouth.deadColor` | Couleur des bouffées, couleur du voile quand la bouche est détruite |
| `mouth.puffs`, `mouth.maxOpacity`, `mouth.deadOpacity` | Nombre de bouffées, opacité avant destruction, opacité une fois détruite |
| `nose.fluid` | `'blood'` (sang) ou `'snot'` (morve) |
| `nose.colors` | Couleur de chaque liquide (le contour et le reflet en sont tirés) |
| `nose.width` | Largeur max de la coulée (u) |
| `nose.slide` | Toboggan : vitesse des rampants qui marchent dans la coulée (1.8 = 80 % plus vite, 1 = pas d'effet) |

#### Pouvoirs des organes (`powers`, commun aux 3 presets)

| Paramètre | Description |
|-----------|-------------|
| `kills` | Éliminations par un talisman pour remplir la jauge, commune aux 3 pouvoirs |
| `BREATH.radius` | Rayon de la zone touchée autour du viseur (u). 0.14 ≈ un tiers de la largeur du visage en diamètre |
| `BREATH.damage`, `BREATH.push` | Dégâts à chaque mau de la zone, recul des survivants (u) |
| `BREATH.trigger`, `BREATH.rearm` | Ouverture de la bouche (0–1) qui déclenche, et sous laquelle il faut redescendre avant un nouveau tir |
| `BREATH.hold` | Secondes bouche grande ouverte avant le tir |
| `BREATH.lipRatioFull` | Sans blendshapes : écart des lèvres / largeur du visage qui vaut « grande ouverte » |
| `FREEZE.duration` | Secondes pendant lesquelles les maux sont figés |
| `FREEZE.trigger`, `FREEZE.rearm`, `FREEZE.hold` | Fermeture des yeux (0–1, l'œil le moins fermé des deux) qui déclenche, seuil de réarmement, secondes yeux fermés (plus long qu'un clignement) |
| `FREEZE.earOpen`, `FREEZE.earClosed` | Sans blendshapes : hauteur / largeur de l'œil ouvert et fermé |
| `GUST.push`, `GUST.damage` | Glissade vers le côté regardé (u ; visage ≈ 1, yeux à ±0,22), dégâts |
| `GUST.margin` | Les maux jusqu'à cette distance au-delà du milieu du visage sont aussi chassés |
| `GUST.trigger`, `GUST.rearm`, `GUST.hold` | Rotation de la tête (degrés) qui déclenche, sous laquelle il faut revenir, secondes tête tournée |
| `BONUS.radius` | Rayon de la bulle bonus (px) |
| `BONUS.reach` | Un organe l'attrape à moins de `radius + reach` px de son centre. Plus grand = plus facile, mais un organe voisin l'attrape en passant |
| `BONUS.speed` | Vitesse de balade (px/s) |
| `BONUS.avoid` | Distance (px) sous laquelle elle s'écarte des organes : pas d'attrape sans vraiment bouger la tête |
| `BONUS.grace` | Secondes après son apparition pendant lesquelles elle ne s'attrape pas |

L'or de départ et la composition des vagues ne sont plus dans les presets : ils sont portés par
les **niveaux** (voir ci-dessous). Les presets gardent les statistiques des maux, des organes et des talismans.

---

## Niveaux

> Un niveau = titre, or de départ, vagues et textes de récit. C'est un objet JSON : l'éditeur
> de niveau (phase 3) produit ce format, et le partage le transporte tel quel.

Fichiers : `src/levels/level-01.js` à `level-03.js`, liste dans `src/levels/index.js`,
format et validation dans `src/levels/levelFormat.js`.

| Niveau | Vagues | Or | Contenu |
|--------|--------|----|---------|
| 1. Les premières fourmis | 3 | 350 | Fourmis, un scarabée à la fin |
| 2. Ce qui bourdonne | 4 | 400 | Arrivée des mouches |
| 3. La nuée | 5 | 400 | Tout à la fois, vagues longues et serrées |

```js
export default {
  version: 1,                          // version du format
  id: 'level-01',
  title: 'Les premières fourmis',
  author: 'Lou',                       // (facultatif) signature, niveaux créés
  startingGold: 350,
  story: {                             // tous les textes sont facultatifs
    intro: 'Ça a commencé par un fourmillement.\n\nRien de grave…',   // avant la vague 1
    chapters: { 2: 'Elles sont revenues…', 3: '…' },  // avant la vague 2, la vague 3
    outro: 'Le fourmillement s’est tu.',              // à la victoire
  },
  waves: [
    { spawner: [
      { maux: 'ANT',    count: 6, delay: 0.9 },
      // maux  : archétype 'ANT' | 'BEETLE' | 'FLY' | 'HORNET', ou l'id d'un mal du bestiaire (phase 2)
      //         ou d'un mal d'un niveau reçu (phase 3)
      // count : nombre de maux du groupe
      // delay : secondes entre deux apparitions
      { maux: 'BEETLE', count: 1, delay: 0, wait: 2 },
      // wait  : (facultatif) secondes d'attente avant ce groupe
    ] },
  ],
};
```

- Les groupes d'une vague passent **l'un après l'autre**.
- Les textes sont du texte brut, jamais du HTML. Une ligne vide (`\n\n`) sépare deux paragraphes.
- Pour ajouter un niveau : écrire `level-04.js` et l'ajouter à la liste de `src/levels/index.js`.
  Un niveau invalide est écarté au chargement, avec la liste de ses erreurs dans la console.
- Ouvrir directement la liste des niveaux, ce niveau mis en avant : `index.html?level=level-03`
  (s'il est verrouillé, ajouter `&unlock=all`).
- **Genre d'un niveau** (`levelKind`, `src/levels/index.js`), d'après son id : niveau du jeu (progression,
  niveau suivant), `essai-…` (essai d'un mal, F.5), `n-…` (créé, G.3), `r-…` (reçu, G.5).

---

## Architecture des fichiers

```
bmad/
├── index.html                  # Page unique : DOM, importmap CDN, canvas AR
├── feuille.html                # F.1 : feuille de maux à imprimer (A4)
├── src/
│   ├── main.js                 # Point d'entrée : init, start, setup UI
│   ├── style.css               # Styles globaux + animations juice
│   │
│   ├── config/
│   │   ├── balance.js          # ★ FICHIER D'ÉQUILIBRAGE — édite ici
│   │   ├── enemyTypes.js       # Géométries + couleurs ennemis (lit balance.js)
│   │   ├── talismans.js        # Talismans : noms, fonctions, apparence ; perles et plumes, talismanRules (H.0)
│   │   ├── advice.js           # H.3 : conseil dynamique (règles qui lisent la vague à venir)
│   │   ├── organs.js           # Landmarks + labels organes (lit balance.js)
│   │   └── towerSlots.js       # 13 emplacements de talisman, symétriques (landmarks MindAR)
│   │
│   ├── levels/                 # E.5 : niveaux (format JSON, validation, 3 niveaux)
│   │   ├── levelFormat.js      # Format d'un niveau + validateLevel()
│   │   ├── index.js            # Liste des niveaux livrés (LEVELS)
│   │   ├── level-01.js … level-03.js
│   │   ├── trialLevel.js       # F.5 : niveau d'essai d'un mal du bestiaire
│   │   ├── editorModel.js      # G.1 / G.2 : opérations de l'éditeur (vagues, groupes, textes)
│   │   ├── fingerprint.js      # G.3 : empreinte d'un niveau (validation « traversé »)
│   │   └── levelPackage.js     # G.4 / G.5 : fichier .ftd.json (envoyer, ouvrir et vérifier)
│   │
│   ├── core/
│   │   ├── GameManager.js      # Orchestrateur : init, update loop, déroulé du niveau, changement de niveau, callbacks UI
│   │   ├── Progress.js         # Progression sauvegardée : niveaux gagnés, Créer / Partager débloqués (E.7)
│   │   ├── Store.js            # G.0 : base IndexedDB `ftd`, une collection par magasin (copie en mémoire)
│   │   ├── Bestiary.js         # F.0 : bestiaire du joueur (magasin `maux`)
│   │   ├── LevelStores.js      # G.0 / G.5 : mes niveaux (`levels`), niveaux reçus (`received`)
│   │   ├── MauLook.js          # F.4 : dessin + appendice animé (images composées, accroches des pattes)
│   │   └── AssetLoader.js      # Chargement du HeadOccluder GLB
│   │
│   ├── systems/
│   │   ├── EnemySystem.js      # Vagues (waveCleared), spawn, update, dégâts organes
│   │   ├── TalismanSystem.js   # Placement + règles des 4 talismans (tir, aura, onde, boucliers) ; fil, perles, cordons (H.0–H.2)
│   │   ├── EconomySystem.js    # Or, HP + boucliers des organes, game over
│   │   ├── OrganFxSystem.js    # Malus des organes : vision, nuage, écoulement
│   │   ├── OrganPowerSystem.js # Pouvoirs des organes : jauge, bulle bonus, Souffle, Temps suspendu, Bourrasque
│   │   └── AudioSystem.js      # Sons synthétiques Web Audio API (sans fichiers)
│   │
│   ├── entities/
│   │   ├── Enemy.js            # Dessin animé + mouvement (rampants glissent, mouches en spirale)
│   │   ├── LegRig.js           # F.4 : 4 pattes procédurales (pieds posés, IK)
│   │   ├── WheelRig.js         # F.4 : 4 roues 3D qui tournent selon la distance, face à la caméra
│   │   ├── Rigs.js             # F.4 : makeRig() + rendu instancié des pattes et roues
│   │   ├── TalismanLook.js     # Bijoux, rubans posés sur la peau, couronnes de bouclier, cordon qui pend (H.1)
│   │   └── Projectile.js       # Projectile homing auto-guidé
│   │
│   ├── sheet/                  # F.1, F.2 : la feuille de cartes
│   │   ├── layout.js           # Mise en page A (mm) : QR codes, groupes, cartes
│   │   ├── sheetSvg.js         # Feuille en SVG à l'échelle (impression)
│   │   ├── scan.js             # Photo → QR codes → homographie → cartes redressées
│   │   └── cutout.js           # Détourage d'une carte + retouche (blancs fermés)
│   │
│   ├── ui/
│   │   ├── CreateUI.js         # Écrans de Créer : bestiaire, scan et revue, fiche du mal, aperçu
│   │   ├── LevelEditorUI.js    # G.0 – G.3 : mes niveaux, éditeur, récit, état « traversé »
│   │   └── ShareUI.js          # G.4 / G.5 : Partager, niveaux reçus (import)
│   │
│   └── utils/
│       ├── HeadSurface.js      # Surface de la tête en espace local : projections + normales lissées
│       └── loadScript.js       # Bibliothèques chargées à la demande (QR codes)
│
└── public/
    └── headOccluder.glb        # Masque 3D invisible qui représente la tête
```

### Flux de données

```
MindAR (face tracking)
    │
    ▼
faceAnchor.group  ← parent de tout ce qui suit le visage
    │
    ├── headOccluder (GLB)     ← surface de référence pour HeadSurface
    ├── organAnchors[]         ← landmarks organes (suivis frame par frame)
    ├── spawnAnchors[]         ← landmarks spawn (bords du crâne)
    ├── towerSlotAnchors[]     ← landmarks emplacements de talisman
    ├── enemy meshes           ← ajoutés par EnemySystem
    ├── talismans, auras, ondes, couronnes ← ajoutés par TalismanSystem
    ├── nuage + écoulement     ← OrganFxSystem (posés sur 10 anchors de landmarks)
    │
faceMesh (mindarThree.addFaceMesh) ← maillage du visage, invisible
    └── voile des yeux         ← OrganFxSystem (moitié du visage, dessiné par-dessus tout)
    └── projectile meshes      ← ajoutés par TalismanSystem
```

---

## Mode Debug

Appuie sur **D** pour activer/désactiver le mode debug.

| Ce que tu vois | Description |
|----------------|-------------|
| HeadOccluder en wireframe | Surface sur laquelle les ennemis rampent |
| Sphères vertes | Landmarks organes (👁👃👄) |
| Cubes blancs | Points de spawn (bords crâne) |
| Sphères bleues | Emplacements de talisman disponibles |
| Sphères roses | Marqueurs de test (front, joues, menton) |

Le panneau de calibrage **HeadOccluder** (échelle + offset Y/Z) est aussi disponible en mode debug.

### Routes et normales (E.0)

Appuie sur **R** ou sur le bouton **🐞** du HUD (téléphone).

| Ce que tu vois | Description |
|----------------|-------------|
| Fil de fer vert pâle | Surface de la tête utilisée pour les calculs (HeadSurface) |
| Point magenta | Centre de la tête (origine des projections) |
| Trait plein coloré | Route **prévue** de chaque ennemi jusqu'à son organe |
| Trait pâle | Trajet **réel** déjà parcouru |
| Flèches jaunes | Normale sous chaque rampant |
| Flèches cyan | Normale de chaque emplacement de talisman |
| Flèches vertes | Axe « haut » de chaque talisman posé |
| Flèches rouges | Organe visé (posé sur la peau) |

Une flèche qui rentre dans la tête = orientation fausse.

---

## Stories implémentées

| Story | Description | État |
|-------|-------------|------|
| A.1 | Init MindAR, scène Three.js, HUD FPS | ✅ |
| A.2 | HeadOccluder invisible + calibration debug | ✅ |
| B.1 | EnemySystem, spawn par vague, CRAWLER/TANK/FLYER | ✅ |
| B.2 | Anchors MindAR par landmark (organes + spawn) | ✅ |
| B.3 | Assets GLB pour les ennemis | ❌ abandonnée (les maux sont des dessins 2D, voir E.2) |
| C.1 | TowerSystem, placement interactif, ghost preview | ✅ |
| C.2 | Ciblage + tir, projectiles homing | ✅ |
| C.3 | HP organes, game over, barres de vie HUD | ✅ |
| D.1 | Cécité progressive (blur + vignette CSS) selon HP yeux | ✅ remplacée par E.4 |
| D.2 | HUD complet (or, vague, pause, mute, toasts) | ✅ |
| D.3 | Sons synthétiques Web Audio API (sans fichiers externes) | ✅ |
| — | Slider vitesse ennemis (debug/équilibrage) | ✅ |
| — | Juice : hit flash, death burst, muzzle flash, écran rouge | ✅ |
| — | Mouche : spirale d'approche avec accélération | ✅ |
| — | Pause complète (mouvement + spawn) | ✅ |
| — | balance.js — équilibrage centralisé + 3 presets | ✅ |
| E.0 | Rampants qui glissent sur la peau, mouches autour de la tête, talismans orientés, debug routes (R / 🐞) | ✅ |
| E.1 | Partie jusqu'au dernier organe, redirection des ennemis | ✅ (à tester sur appareil) |
| E.2 | Maux dessinés : fourmi, scarabée, mouche, animés, dessin remplaçable | ✅ (à tester sur appareil) |
| E.3 | Talismans : Épine, Ancre, Éventail, Égide (attaquer, ralentir, repousser, protéger) | ✅ (à tester sur appareil) |
| E.4 | Malus des organes : côté de la vue flou puis noir par œil, nuage sous la bouche, cascade du nez + toboggan | ✅ (à tester sur appareil) |
| E.5 | Niveaux, vagues, préparation, récit, victoire ; 3 niveaux | ✅ (à tester sur appareil) |
| E.6 | Le Souffle : jauge, visée avec la tête, tir bouche grande ouverte | ✅ |
| E.8 | Pouvoirs des yeux (Temps suspendu) et du nez (Bourrasque), bulle bonus à attraper avec l'organe du pouvoir | ✅ (à tester sur appareil) |
| E.7 | Menu Jouer / Créer / Partager, niveaux débloqués un par un, progression sauvegardée, rejouer et retour au menu sans recharger | ✅ (à tester sur appareil) |
| F.0 | Bestiaire : maux du joueur gardés sur l'appareil, écran Créer, archétype Frelon | ✅ (à tester sur appareil) |
| F.1 | Feuille de cartes à imprimer, 4 QR codes aux coins | ✅ (à imprimer) |
| F.2 | Scanner la feuille : QR codes, redressement, détourage, revue, retouche | ✅ (à tester avec une photo de téléphone) |
| F.3 | Fiche du mal : Déplacement, Corps, Taille, Pattes, nom et récit, aperçu animé | ✅ (à tester sur appareil) |
| F.4 | Appendices : 4 pattes procédurales (tubes coudés, pieds posés), roues 3D qui tournent, chenilles, ailes, hélice | ✅ (à tester sur appareil) |
| F.5 | Essai sur le visage, maux « en jeu » dans les niveaux | ✅ (à tester sur appareil) |
| G.0 | Mes niveaux : stockage commun (base `ftd` v2), onglets Mes maux / Mes niveaux | ✅ (à tester sur appareil) |
| G.1 | Éditeur de niveau : vagues, groupes, mal, nombre, rythme, attente, or de départ | ✅ (à tester sur appareil) |
| G.2 | Récit du niveau : ouverture, textes entre les vagues, fin, signature | ✅ (à tester sur appareil) |
| G.3 | Traverser son niveau : validation par empreinte, Partager débloqué | ✅ (à tester sur appareil) |
| G.4 | Partager : un fichier .ftd.json, feuille de partage ou téléchargement | ✅ (à tester entre deux téléphones) |
| G.5 | Niveaux reçus : ouvrir, vérifier, jouer, retirer | ✅ (à tester entre deux téléphones) |
| H.0 | Perles et plumes : 5 perles, 2 plumes par talisman, prix, longueur selon l'emplacement | ✅ |
| H.1 | Le cordon qui pend vers le bas de l'écran, sur la peau, et se balance | ✅ |
| H.2 | Enfiler en jeu : toucher un talisman posé, le fil, avant → après, Enfiler | ✅ |
| H.3 | Conseil dynamique : une suggestion facultative d'après la vague à venir | ✅ |

---

## Stack technique

| Technologie | Version | Rôle |
|-------------|---------|------|
| [MindAR](https://hiukim.github.io/mind-ar-js-doc/) | 1.2.5 | Face tracking (MediaPipe FaceMesh 468 pts) |
| [Three.js](https://threejs.org/) | 0.160.0 | Rendu 3D WebGL |
| Web Audio API | natif | Sons synthétiques sans fichiers |
| HTML/CSS/JS | pur | Aucun build tool, aucun npm |
| `importmap` | CDN jsDelivr | Résolution des modules ES |

### Pourquoi pas de build tool ?

Le projet est conçu pour être ouvert directement depuis un serveur statique,
sans Node.js, sans compilation. Un `<script type="importmap">` dans `index.html`
remplace le bundler.

---

## Limitations connues

| Limitation | Explication |
|------------|-------------|
| iOS Safari : audio au premier geste | Web Audio API requiert un geste utilisateur. `AudioSystem.unlock()` est appelé sur le tap "Démarrer". |
| `backdrop-filter` variable | Le flou des yeux utilise `backdrop-filter: blur()`. Peu supporté sur Firefox Android, coûteux sur les vieux téléphones : coupé automatiquement si les FPS chutent (voile gris à la place). |
| Face tracking perdu | Si MindAR perd le visage, les anchors restent à leur dernière position. Les ennemis continuent de bouger. |
| Pas de sauvegarde en cours de niveau | Seuls les niveaux gagnés sont gardés. Quitter ou recharger pendant un niveau le fait recommencer. |
| Pas de « Menu » en pleine partie | Le retour au menu se fait depuis l'écran de victoire ou de défaite. |
| Partager sans serveur | Un fichier à envoyer (Messages, AirDrop, mail) puis à ouvrir dans Jouer. Pas encore de lien court ni de galerie (version 2, avec modération). Un niveau reçu ne peut pas être renvoyé. |
| Données sur l'appareil | Maux, niveaux créés et niveaux reçus restent dans le navigateur (IndexedDB, par adresse du site). Vider les données du site les efface. Seul un niveau traversé peut sortir, dans un fichier. |
| Scan | Il faut une photo de la feuille entière, avec au moins 3 des 4 QR codes lisibles. Les traits fins et clairs (crayon à peine appuyé) peuvent être perdus. |
