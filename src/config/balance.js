// ============================================================
// balance.js — FICHIER D'ÉQUILIBRAGE CENTRAL
//
// TOUS les chiffres du jeu sont ici : HP, vitesses, coûts,
// dégâts, composition des vagues, etc.
//
// ► Pour changer de preset, modifie UNE SEULE LIGNE tout en bas :
//      export const BALANCE = EASY;   ← mode facile
//      export const BALANCE = NORMAL; ← mode normal (défaut)
//      export const BALANCE = HARD;   ← mode difficile
//
// ► Pour créer ta propre version : copie NORMAL, renomme-la,
//   ajuste les valeurs, puis exporte-la.
// ============================================================


// ============================================================
// MALUS DES ORGANES (E.4) — partagés par les 3 presets
// (copie l'objet dans un preset pour le régler différemment)
//
// Intensité d'un malus : 0 tant que l'organe a plus de `start` × PV max,
// puis monte jusqu'à 1 à 0 PV. Paliers de la story :
//   60–31 % : léger    30–1 % : fort    0 % : organe détruit (malus maximal)
// ============================================================
const ORGAN_FX = {
  smoothing: 2.5,         // vitesse d'interpolation des effets (1/s) : plus grand = plus sec

  eyes: {                 // effet ACCROCHÉ AU VISAGE, une moitié du visage par œil
    start:       0.6,     // flou dès 60 % de PV
    blurMax:     6,       // flou max (px) — coûteux : coupé tout seul si les FPS chutent
    spotStart:   0.3,     // tache sombre dès 30 % de PV, qui part de l'œil
    spotMax:     0.42,    // rayon max de la tache (part de la largeur du visage)
    deadOpacity: 0.97,    // œil détruit : moitié du visage effacée (noire)
  },

  mouth: {                // nuage nauséabond accroché sous la bouche
    start:       0.6,
    color:       0x8fae3a,
    deadColor:   0x7a9440, // voile dense quand la bouche est détruite
    puffs:       9,       // nombre de bouffées
    maxOpacity:  0.55,    // nuage avant destruction
    deadOpacity: 0.92,    // bouche détruite : bas du visage masqué
  },

  nose: {                 // cascade façon dessin animé : narines → lèvres → menton
    start:  0.6,
    fluid:  'blood',      // 'blood' (sang) | 'snot' (morve)
    colors: { blood: 0xc0121e, snot: 0xa9c43c },
    width:  0.04,         // largeur max de la coulée (largeur du visage ≈ 1)
    slide:  1.8,          // TOBOGGAN : vitesse des rampants qui marchent dans la coulée (×)
  },
};


// ============================================================
// PRESET : EASY
// Idéal pour tester le placement des talismans et observer
// les ennemis sans pression de temps.
// ============================================================
const EASY = {
  // ── Économie ───────────────────────────────────────────
  startingGold: 800,            // or de départ

  // ── Dégâts de contact ──────────────────────────────────
  enemyDamagePerSecond: 2,      // DPS infligé à un organe par ennemi au contact

  // ── Ennemis ────────────────────────────────────────────
  enemies: {
    ANT: {
      hp:     15,               // points de vie
      speed:  0.022,            // unités/seconde (face anchor)
      bounty: 12,               // or gagné à la mort
    },
    BEETLE: {
      hp:     35,
      speed:  0.010,
      bounty: 30,
    },
    FLY: {
      hp:          8,
      speed:       0.04,
      bounty:      18,
      orbitStartRadius: 0.20,   // rayon initial de la spirale (u)
      spiralRate:       0.004,  // resserrement par seconde (u/s) → ~28 s avant contact
    },
  },

  // ── Organes vitaux ─────────────────────────────────────
  organs: {
    LEFT_EYE:  { hp: 50, maxHp: 50, damageRadius: 0.08 },
    RIGHT_EYE: { hp: 50, maxHp: 50, damageRadius: 0.08 },
    NOSE:      { hp: 60, maxHp: 60, damageRadius: 0.07 },
    MOUTH:     { hp: 55, maxHp: 55, damageRadius: 0.08 },
  },

  // ── Talismans (E.3) ────────────────────────────────────
  // range : portée en unités visage (largeur du visage ≈ 1)
  // ATTACK  : damage par tir, fireRate tirs/s
  // SLOW    : slowFactor = multiplicateur de vitesse (0.4 = 40 % de la vitesse)
  // PUSH    : pushDistance = recul, pushInterval = s entre deux impulsions, damage
  // PROTECT : shield = PV du bouclier, shieldRegen = PV/s, regenDelay = s sans coup
  //           avant la recharge. range = distance talisman → organe protégé
  talismans: {
    ATTACK:  { cost: 75,  range: 0.27, damage: 12, fireRate: 1.2 },   // portée ×1.5 après essai (0.18)
    SLOW:    { cost: 90,  range: 0.17, slowFactor: 0.4 },
    PUSH:    { cost: 100, range: 0.15, pushDistance: 0.08, pushInterval: 2.0, damage: 3 },
    PROTECT: { cost: 110, range: 0.27, shield: 25, shieldRegen: 1.5, regenDelay: 2.5 },
  },

  // ── Malus des organes (E.4) ────────────────────────────
  organFx: ORGAN_FX,

  // ── Vagues ─────────────────────────────────────────────
  // spawner : liste de { type, count, delay }.
  //   type  = archétype ('ANT' | 'BEETLE' | 'FLY') ou id d'un mau
  //   count = nombre d'ennemis de ce groupe
  //   delay = secondes entre chaque spawn du groupe
  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'ANT',    count: 3, delay: 0.9 },
        { type: 'BEETLE', count: 1, delay: 2.5 },
        { type: 'FLY',    count: 2, delay: 0.6 },
      ],
    },
  ],
};


// ============================================================
// PRESET : NORMAL (valeurs de référence)
// ============================================================
const NORMAL = {
  startingGold: 500,
  enemyDamagePerSecond: 4,

  enemies: {
    ANT:    { hp: 20,  speed: 0.035, bounty: 10 },
    BEETLE: { hp: 50,  speed: 0.018, bounty: 25 },
    FLY:    { hp: 10,  speed: 0.05,  bounty: 15,
               orbitStartRadius: 0.22, spiralRate: 0.006 },
  },

  organs: {
    LEFT_EYE:  { hp: 30, maxHp: 30, damageRadius: 0.08 },
    RIGHT_EYE: { hp: 30, maxHp: 30, damageRadius: 0.08 },
    NOSE:      { hp: 40, maxHp: 40, damageRadius: 0.07 },
    MOUTH:     { hp: 35, maxHp: 35, damageRadius: 0.08 },
  },

  talismans: {
    ATTACK:  { cost: 100, range: 0.225, damage: 10, fireRate: 1.0 },  // portée ×1.5 après essai (0.15)
    SLOW:    { cost: 120, range: 0.14, slowFactor: 0.5 },
    PUSH:    { cost: 140, range: 0.12, pushDistance: 0.06, pushInterval: 2.5, damage: 2 },
    PROTECT: { cost: 150, range: 0.24, shield: 15, shieldRegen: 1, regenDelay: 3 },
  },

  organFx: ORGAN_FX,

  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'ANT',    count: 5, delay: 0.6 },
        { type: 'BEETLE', count: 2, delay: 1.5 },
        { type: 'FLY',    count: 3, delay: 0.4 },
      ],
    },
  ],
};


// ============================================================
// PRESET : HARD
// Ennemis plus rapides et résistants, organes fragiles,
// talismans plus chers, spirale FLY accélérée.
// ============================================================
const HARD = {
  startingGold: 300,
  enemyDamagePerSecond: 7,

  enemies: {
    ANT:    { hp: 30,  speed: 0.055, bounty: 8  },
    BEETLE: { hp: 85,  speed: 0.028, bounty: 20 },
    FLY:    { hp: 18,  speed: 0.07,  bounty: 12,
               orbitStartRadius: 0.20, spiralRate: 0.011 },
  },

  organs: {
    LEFT_EYE:  { hp: 18, maxHp: 18, damageRadius: 0.08 },
    RIGHT_EYE: { hp: 18, maxHp: 18, damageRadius: 0.08 },
    NOSE:      { hp: 24, maxHp: 24, damageRadius: 0.07 },
    MOUTH:     { hp: 20, maxHp: 20, damageRadius: 0.08 },
  },

  talismans: {
    ATTACK:  { cost: 120, range: 0.195, damage:  8, fireRate: 0.9 },  // portée ×1.5 après essai (0.13)
    SLOW:    { cost: 150, range: 0.12, slowFactor: 0.6 },
    PUSH:    { cost: 170, range: 0.10, pushDistance: 0.05, pushInterval: 3.0, damage: 1 },
    PROTECT: { cost: 190, range: 0.24, shield: 10, shieldRegen: 0.7, regenDelay: 4 },
  },

  organFx: ORGAN_FX,

  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'ANT',    count: 8, delay: 0.35 },
        { type: 'BEETLE', count: 3, delay: 1.0  },
        { type: 'FLY',    count: 5, delay: 0.25 },
      ],
    },
  ],
};


// ============================================================
// ► CHOIX ACTIF — change cette ligne pour switcher de preset
// ============================================================
export const BALANCE = NORMAL;
