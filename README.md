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

- Les **ennemis** (CRAWLER, TANK, FLYER) spawnent sur les bords du crâne
  et progressent vers tes organes vitaux en rampant sur la surface de ta tête.
- Tu **places des tours** (Laser, Missile, Tesla) sur des emplacements prédéfinis
  sur le front, les joues et le menton.
- Chaque **organe** (œil gauche, œil droit, nez, bouche) a des HP indépendants.
  Un seul organe détruit = **Game Over**.
- Les yeux endommagés provoquent un effet de **cécité progressive** (blur + vignette).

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

### Placement des tours

| Action | Description |
|--------|-------------|
| Tap **Laser / Missile / Tesla** | Entre en mode placement |
| Tap ton visage | Sélectionne l'emplacement le plus proche |
| **✓ Placer** | Confirme et dépense l'or |
| **✕** | Annule |

- Les emplacements libres (points bleus) s'affichent en mode placement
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

| Ennemi | Comportement | Danger |
|--------|-------------|--------|
| **CRAWLER** 🔴 | Rampe directement vers un organe | Rapide, swarmable |
| **TANK** 🟣 | Rampe lentement, très résistant | Prend du DPS soutenu |
| **FLYER** 🔵 | Orbite en spirale, accélère en approchant | Priorité : le descendre avant qu'il touche |

### Towers

| Tour | Coût | Portée | Dégâts | Cadence | Usage |
|------|------|--------|--------|---------|-------|
| **Laser** ⬡ | 100g | petite | faible | rapide | anti-CRAWLER swarm |
| **Missile** ▲ | 150g | grande | élevés | lente | anti-TANK |
| **Tesla** ◆ | 200g | moyenne | moyens | moyenne | polyvalent |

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
    CRAWLER: { hp: 25, speed: 0.04, bounty: 10 },
    TANK:    { hp: 60, speed: 0.022, bounty: 28 },
    FLYER:   { hp: 12, speed: 0.055, bounty: 16,
               orbitStartRadius: 0.21, spiralRate: 0.007 },
  },

  organs: {
    LEFT_EYE:  { hp: 35, maxHp: 35, damageRadius: 0.08 },
    RIGHT_EYE: { hp: 35, maxHp: 35, damageRadius: 0.08 },
    NOSE:      { hp: 45, maxHp: 45, damageRadius: 0.07 },
    MOUTH:     { hp: 40, maxHp: 40, damageRadius: 0.08 },
  },

  towers: {
    LASER:   { cost: 90,  range: 0.16, damage: 11, fireRate: 1.1 },
    MISSILE: { cost: 140, range: 0.23, damage: 22, fireRate: 0.55 },
    TESLA:   { cost: 190, range: 0.19, damage: 16, fireRate: 0.85 },
  },

  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'CRAWLER', count: 6, delay: 0.5 },
        { type: 'FLYER',   count: 3, delay: 0.4 },
        { type: 'TANK',    count: 2, delay: 1.2 },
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

#### Ennemis (CRAWLER / TANK)

| Paramètre | Unité | Description |
|-----------|-------|-------------|
| `hp` | points | Points de vie |
| `speed` | u/s | Vitesse de déplacement (unités face anchor / seconde). 0.035 ≈ lent, 0.08 ≈ rapide |
| `bounty` | or | Or gagné quand l'ennemi est tué |

#### Ennemi FLYER (paramètres supplémentaires)

| Paramètre | Unité | Description |
|-----------|-------|-------------|
| `orbitStartRadius` | u | Rayon initial de la spirale. 0.20 = près du visage, 0.30 = plus loin |
| `spiralRate` | u/s | Vitesse de resserrement de la spirale. 0.004 = lent (~28s), 0.012 = rapide (~10s) |

#### Organes

| Paramètre | Description |
|-----------|-------------|
| `hp` / `maxHp` | Points de vie (mettre la même valeur pour les deux) |
| `damageRadius` | Distance à laquelle un ennemi inflige des dégâts (u). Plus grand = zone de danger plus large |

#### Tours

| Paramètre | Description |
|-----------|-------------|
| `cost` | Coût en or |
| `range` | Portée de détection des ennemis (u). 0.15 ≈ petite, 0.25 ≈ grande |
| `damage` | Dégâts par projectile |
| `fireRate` | Tirs par seconde. 0.5 = lent, 2.0 = très rapide |

#### Vagues

```js
waves: [
  {
    waveId: 1,           // numéro affiché dans le HUD
    spawner: [
      { type: 'CRAWLER', count: 5, delay: 0.6 },
      // type  : 'CRAWLER' | 'TANK' | 'FLYER'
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
│   │   ├── towerTypes.js       # Géométries + couleurs tours (lit balance.js)
│   │   ├── organs.js           # Landmarks + labels organes (lit balance.js)
│   │   ├── waves.js            # Alias pour BALANCE.waves
│   │   └── towerSlots.js       # 13 emplacements de tour (landmarks MindAR)
│   │
│   ├── core/
│   │   ├── GameManager.js      # Orchestrateur : init, update loop, callbacks UI
│   │   └── AssetLoader.js      # Chargement du HeadOccluder GLB
│   │
│   ├── systems/
│   │   ├── EnemySystem.js      # Spawn, update, détection dégâts organes
│   │   ├── TowerSystem.js      # Placement, ciblage, tir des projectiles
│   │   ├── EconomySystem.js    # Or, HP organes, game over
│   │   └── AudioSystem.js      # Sons synthétiques Web Audio API (sans fichiers)
│   │
│   ├── entities/
│   │   ├── Enemy.js            # Mesh + mouvement (CRAWLER/TANK rampe, FLYER spirale)
│   │   └── Projectile.js       # Projectile homing auto-guidé
│   │
│   └── utils/
│       └── SurfaceCrawler.js   # Raycast + orientation sur la surface du headOccluder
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
    ├── headOccluder (GLB)     ← surface de référence pour SurfaceCrawler
    ├── organAnchors[]         ← landmarks organes (suivis frame par frame)
    ├── spawnAnchors[]         ← landmarks spawn (bords du crâne)
    ├── towerSlotAnchors[]     ← landmarks emplacements de tour
    ├── enemy meshes           ← ajoutés par EnemySystem
    ├── tower meshes           ← ajoutés par TowerSystem
    └── projectile meshes      ← ajoutés par TowerSystem
```

---

## Mode Debug

Appuie sur **D** pour activer/désactiver le mode debug.

| Ce que tu vois | Description |
|----------------|-------------|
| HeadOccluder en wireframe | Surface sur laquelle les ennemis rampent |
| Sphères vertes | Landmarks organes (👁👃👄) |
| Cubes blancs | Points de spawn (bords crâne) |
| Sphères bleues | Emplacements de tour disponibles |
| Sphères roses | Marqueurs de test (front, joues, menton) |

Le panneau de calibrage **HeadOccluder** (échelle + offset Y/Z) est aussi disponible en mode debug.

---

## Stories implémentées

| Story | Description | État |
|-------|-------------|------|
| A.1 | Init MindAR, scène Three.js, HUD FPS | ✅ |
| A.2 | HeadOccluder invisible + calibration debug | ✅ |
| B.1 | EnemySystem, spawn par vague, CRAWLER/TANK/FLYER | ✅ |
| B.2 | Anchors MindAR par landmark (organes + spawn) | ✅ |
| B.3 | Assets GLB pour les ennemis | ⏳ (en attente des modèles) |
| C.1 | TowerSystem, placement interactif, ghost preview | ✅ |
| C.2 | Ciblage + tir, projectiles homing | ✅ |
| C.3 | HP organes, game over, barres de vie HUD | ✅ |
| D.1 | Cécité progressive (blur + vignette CSS) selon HP yeux | ✅ |
| D.2 | HUD complet (or, vague, pause, mute, toasts) | ✅ |
| D.3 | Sons synthétiques Web Audio API (sans fichiers externes) | ✅ |
| — | Slider vitesse ennemis (debug/équilibrage) | ✅ |
| — | Juice : hit flash, death burst, muzzle flash, écran rouge | ✅ |
| — | FLYER spirale d'approche avec accélération | ✅ |
| — | Pause complète (mouvement + spawn) | ✅ |
| — | balance.js — équilibrage centralisé + 3 presets | ✅ |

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
| `backdrop-filter` variable | L'effet de cécité utilise `backdrop-filter: blur()`. Peu supporté sur Firefox Android. |
| Face tracking perdu | Si MindAR perd le visage, les anchors restent à leur dernière position. Les ennemis continuent de bouger. |
| Un seul type de vague | `TEST_WAVE` est rejoué en boucle. Les vagues suivantes (progression de difficulté) ne sont pas encore implémentées. |
| Pas de sauvegarde | Rechargement = nouvelle partie. |
| Pas de multi-vagues | Le jeu ne relance pas automatiquement de vague quand la première est terminée. |
