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
// PRESET : EASY
// Idéal pour tester le placement des tours et observer
// les ennemis sans pression de temps.
// ============================================================
const EASY = {
  // ── Économie ───────────────────────────────────────────
  startingGold: 800,            // or de départ

  // ── Dégâts de contact ──────────────────────────────────
  enemyDamagePerSecond: 2,      // DPS infligé à un organe par ennemi au contact

  // ── Ennemis ────────────────────────────────────────────
  enemies: {
    CRAWLER: {
      hp:     15,               // points de vie
      speed:  0.022,            // unités/seconde (face anchor)
      bounty: 12,               // or gagné à la mort
    },
    TANK: {
      hp:     35,
      speed:  0.010,
      bounty: 30,
    },
    FLYER: {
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

  // ── Tours ──────────────────────────────────────────────
  towers: {
    LASER:   { cost: 75,  range: 0.18, damage: 12, fireRate: 1.2 },
    MISSILE: { cost: 110, range: 0.25, damage: 28, fireRate: 0.6 },
    TESLA:   { cost: 150, range: 0.22, damage: 18, fireRate: 1.0 },
  },

  // ── Vagues ─────────────────────────────────────────────
  // spawner : liste de { type, count, delay }.
  //   type  = 'CRAWLER' | 'TANK' | 'FLYER'
  //   count = nombre d'ennemis de ce groupe
  //   delay = secondes entre chaque spawn du groupe
  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'CRAWLER', count: 3, delay: 0.9 },
        { type: 'TANK',    count: 1, delay: 2.5 },
        { type: 'FLYER',   count: 2, delay: 0.6 },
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
    CRAWLER: { hp: 20,  speed: 0.035, bounty: 10 },
    TANK:    { hp: 50,  speed: 0.018, bounty: 25 },
    FLYER:   { hp: 10,  speed: 0.05,  bounty: 15,
               orbitStartRadius: 0.22, spiralRate: 0.006 },
  },

  organs: {
    LEFT_EYE:  { hp: 30, maxHp: 30, damageRadius: 0.08 },
    RIGHT_EYE: { hp: 30, maxHp: 30, damageRadius: 0.08 },
    NOSE:      { hp: 40, maxHp: 40, damageRadius: 0.07 },
    MOUTH:     { hp: 35, maxHp: 35, damageRadius: 0.08 },
  },

  towers: {
    LASER:   { cost: 100, range: 0.15, damage: 10, fireRate: 1.0 },
    MISSILE: { cost: 150, range: 0.22, damage: 20, fireRate: 0.5 },
    TESLA:   { cost: 200, range: 0.18, damage: 15, fireRate: 0.8 },
  },

  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'CRAWLER', count: 5, delay: 0.6 },
        { type: 'TANK',    count: 2, delay: 1.5 },
        { type: 'FLYER',   count: 3, delay: 0.4 },
      ],
    },
  ],
};


// ============================================================
// PRESET : HARD
// Ennemis plus rapides et résistants, organes fragiles,
// tours plus chères, spirale FLYER accélérée.
// ============================================================
const HARD = {
  startingGold: 300,
  enemyDamagePerSecond: 7,

  enemies: {
    CRAWLER: { hp: 30,  speed: 0.055, bounty: 8  },
    TANK:    { hp: 85,  speed: 0.028, bounty: 20 },
    FLYER:   { hp: 18,  speed: 0.07,  bounty: 12,
               orbitStartRadius: 0.20, spiralRate: 0.011 },
  },

  organs: {
    LEFT_EYE:  { hp: 18, maxHp: 18, damageRadius: 0.08 },
    RIGHT_EYE: { hp: 18, maxHp: 18, damageRadius: 0.08 },
    NOSE:      { hp: 24, maxHp: 24, damageRadius: 0.07 },
    MOUTH:     { hp: 20, maxHp: 20, damageRadius: 0.08 },
  },

  towers: {
    LASER:   { cost: 120, range: 0.13, damage:  8, fireRate: 0.9 },
    MISSILE: { cost: 180, range: 0.20, damage: 18, fireRate: 0.4 },
    TESLA:   { cost: 240, range: 0.16, damage: 13, fireRate: 0.7 },
  },

  waves: [
    {
      waveId: 1,
      spawner: [
        { type: 'CRAWLER', count: 8, delay: 0.35 },
        { type: 'TANK',    count: 3, delay: 1.0  },
        { type: 'FLYER',   count: 5, delay: 0.25 },
      ],
    },
  ],
};


// ============================================================
// ► CHOIX ACTIF — change cette ligne pour switcher de preset
// ============================================================
export const BALANCE = NORMAL;
