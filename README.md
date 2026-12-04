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
5. [Architecture des fichiers](#architecture-des-fichiers)
6. [Mode Debug](#mode-debug)
7. [Stories implémentées](#stories-implémentées)
8. [Stack technique](#stack-technique)
9. [Limitations connues](#limitations-connues)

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

### Démarrage

1. Appuie sur **Démarrer** → autorise la caméra
2. Pointe la caméra vers ton visage jusqu'à ce que MindAR détecte le maillage
3. Les ennemis apparaissent automatiquement 3 secondes après le chargement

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

### HUD

| Élément | Description |
|---------|-------------|
| 💰 `Xg` | Or disponible |
| Vague `N` | Numéro de vague |
| 🐢 ────── 🐇 | Slider vitesse des ennemis (×0.1 → ×2.0) |
| ⏸ | Pause / Reprise |
| 🔊 / 🔇 | Son on/off |
| `-- fps` | Compteur de performances |
| Barres 👁👃👄 | HP des organes (vert → orange → rouge) |

### Ennemis

| Archétype | Comportement | Danger |
|-----------|-------------|--------|
| **ANT** — Fourmi 🔴 | Glisse sur la peau vers un organe, trottine | Rapide, en nombre |
| **BEETLE** — Scarabée 🟣 | Glisse lentement, très résistant, se balance | Prend du DPS soutenu |
| **FLY** — Mouche 🔵 | Spirale autour de la tête, accélère en approchant | Priorité : la descendre avant qu'elle touche |

Chaque mau est un **dessin** (image transparente) posé sur un archétype : l'archétype donne
le comportement et l'animation, le dessin est purement cosmétique. Dessins par défaut dans
`assets/maux/` ; archétypes dans `src/config/archetypes.js`, modèle de données dans `src/config/maux.js`.

**Rendu des rampants** : touche **B** ou bouton **🪧** du HUD (choix mémorisé sur l'appareil).

| Rendu | Description |
|-------|-------------|
| **Face caméra** (défaut, 🪧 allumé) | Le dessin fait toujours face à la caméra, sa tête tournée vers le sens de marche à l'écran. Il est décollé d'une demi-taille au-dessus de la peau : on le voit arriver sur les bords du visage |
| **À plat** | Le dessin est posé sur la peau comme un autocollant. Plus « collé », mais vu par la tranche sur les bords du visage |

Les mouches sont toujours face caméra. Réglages dans `DRAWING_STYLE` (`src/config/archetypes.js`).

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
les perles et la plume (phase 4) sont vides pour l'instant.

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
  startingGold: 650,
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

  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'ANT',    count: 6, delay: 0.5 },
        { type: 'FLY',    count: 3, delay: 0.4 },
        { type: 'BEETLE', count: 2, delay: 1.2 },
      ],
    },
  ],
};

export const BALANCE = MA_VERSION;
```

### Référence des paramètres

#### Économie

| Paramètre | Type | Description |
|-----------|------|-------------|
| `startingGold` | number | Or de départ du joueur |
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

#### Vagues

```js
waves: [
  {
    waveId: 1,           // numéro affiché dans le HUD
    spawner: [
      { type: 'ANT', count: 5, delay: 0.6 },
      // type  : archétype 'ANT' | 'BEETLE' | 'FLY' (ou `maux:` un mau du bestiaire, phase 2)
      // count : nombre d'ennemis dans ce groupe
      // delay : secondes entre chaque spawn du groupe
    ],
  },
  // Ajoute d'autres objets pour des vagues supplémentaires
],
```

---

## Architecture des fichiers

```
bmad/
├── index.html                  # Page unique : DOM, importmap CDN, canvas AR
├── src/
│   ├── main.js                 # Point d'entrée : init, start, setup UI
│   ├── style.css               # Styles globaux + animations juice
│   │
│   ├── config/
│   │   ├── balance.js          # ★ FICHIER D'ÉQUILIBRAGE — édite ici
│   │   ├── enemyTypes.js       # Géométries + couleurs ennemis (lit balance.js)
│   │   ├── talismans.js        # Talismans : noms, fonctions, apparence (lit balance.js)
│   │   ├── organs.js           # Landmarks + labels organes (lit balance.js)
│   │   ├── waves.js            # Alias pour BALANCE.waves
│   │   └── towerSlots.js       # 13 emplacements de talisman, symétriques (landmarks MindAR)
│   │
│   ├── core/
│   │   ├── GameManager.js      # Orchestrateur : init, update loop, callbacks UI
│   │   └── AssetLoader.js      # Chargement du HeadOccluder GLB
│   │
│   ├── systems/
│   │   ├── EnemySystem.js      # Spawn, update, détection dégâts organes
│   │   ├── TalismanSystem.js   # Placement + règles des 4 talismans (tir, aura, onde, boucliers)
│   │   ├── EconomySystem.js    # Or, HP + boucliers des organes, game over
│   │   ├── OrganFxSystem.js    # Malus des organes : vision, nuage, écoulement
│   │   └── AudioSystem.js      # Sons synthétiques Web Audio API (sans fichiers)
│   │
│   ├── entities/
│   │   ├── Enemy.js            # Dessin animé + mouvement (rampants glissent, mouches en spirale)
│   │   ├── TalismanLook.js     # Bijoux, rubans posés sur la peau, couronnes de bouclier
│   │   └── Projectile.js       # Projectile homing auto-guidé
│   │
│   └── utils/
│       └── HeadSurface.js      # Surface de la tête en espace local : projections + normales lissées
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
| Un seul type de vague | `TEST_WAVE` est rejoué en boucle. Les vagues suivantes (progression de difficulté) ne sont pas encore implémentées. |
| Pas de sauvegarde | Rechargement = nouvelle partie. |
| Pas de multi-vagues | Le jeu ne relance pas automatiquement de vague quand la première est terminée. |
