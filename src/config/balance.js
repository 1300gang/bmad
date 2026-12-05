// ============================================================
// balance.js — FICHIER D'ÉQUILIBRAGE CENTRAL
//
// Les chiffres du jeu sont ici : HP, vitesses, coûts, dégâts,
// bonus de fin de vague, etc.
// E.5 : la composition des vagues et l'or de départ sont portés
// par les NIVEAUX (src/levels/), plus par les presets.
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
// POUVOIRS DES ORGANES (E.6) — partagés par les 3 presets
// ============================================================
const POWERS = {
  kills: 10,              // éliminations par un talisman pour remplir la jauge, commune aux 3 pouvoirs (E.8)
  BREATH: {               // le Souffle (bouche) : viser avec la tête, ouvrir grand la bouche
    radius:  0.14,        // rayon de la zone touchée autour du viseur (largeur du visage ≈ 1 ; 0.10 au départ, trop petit à l'écran)
    damage:  25,          // dégâts à chaque mau de la zone (volants compris)
    push:    0.08,        // recul des survivants
    // Détection de la bouche ouverte (0 = fermée, 1 = grande ouverte)
    trigger: 0.5,         // déclenche au-dessus de ce seuil…
    rearm:   0.25,        // …puis il faut repasser sous celui-ci avant un nouveau tir
    hold:    0.15,        // secondes bouche ouverte avant le tir (pas de tir en parlant)
    lipRatioFull: 0.3,    // secours sans blendshapes : écart des lèvres / largeur du visage = 1
  },
  FREEZE: {               // le Temps suspendu (yeux) : fermer les deux yeux (E.8)
    duration: 5,          // secondes pendant lesquelles les maux sont figés
    // Détection des yeux fermés (0 = ouverts, 1 = fermés ; on prend l'œil le moins fermé des deux)
    trigger: 0.5,
    rearm:   0.3,
    hold:    0.6,         // plus long qu'un clignement (0,1 à 0,4 s)
    earOpen: 0.26,        // secours sans blendshapes : hauteur / largeur de l'œil ouvert…
    earClosed: 0.08,      // …et fermé
  },
  GUST: {                 // la Bourrasque (nez) : tourner la tête à gauche ou à droite (E.8)
    push:    0.3,         // glissade vers le côté regardé (largeur du visage ≈ 1, yeux à ±0,22)
    damage:  5,           // surtout une poussée : une mouche (10 PV) survit
    margin:  0.05,        // les maux jusqu'à cette distance au-delà du milieu du visage sont aussi chassés
    // Détection de la rotation de la tête (degrés, 0 = face à la caméra)
    trigger: 25,
    rearm:   12,
    hold:    0.12,
  },
  BONUS: {                // la bulle bonus (E.8) : jauge pleine → elle se balade à l'écran pendant la vague ;
                          // l'organe qui la touche donne son pouvoir. En pixels CSS
    radius: 28,           // rayon de la bulle
    reach:  6,            // un organe l'attrape à moins de radius + reach de son centre (il doit entrer dans la bulle :
                          // à 18, l'œil l'attrapait en passant quand on visait avec le nez)
    speed:  45,           // vitesse de balade (px/s)
    avoid:  120,          // elle s'écarte des organes plus proches que ça : pas d'attrape sans bouger la tête
    grace:  0.6,          // secondes après son apparition pendant lesquelles elle ne s'attrape pas
  },
};


// ============================================================
// PERLES ET PLUMES (H.0) — talismans combinatoires, partagés par les 3 presets
//
// Les prix sont une part du prix du talisman : ils suivent le preset.
// Les perles d'un même type s'additionnent (2 Ambre = +30 % de portée),
// la plume s'applique ensuite (multiplicateurs).
// ============================================================
const BEADS = {
  beadShare:   0.35,      // prix d'une perle = 35 % du prix du talisman…
  beadGrowth:  0.35,      // …+35 % par perle déjà enfilée (Épine : 35, 45, 60, 70g)
  featherShare: 0.8,      // prix d'une plume = 80 % du prix du talisman
  capacity: { forehead: 4, cheek: 3, chin: 2 },   // perles max selon l'emplacement (la plume ne compte pas)

  // Perles (par perle enfilée)
  REACH:  { range: 0.15 },                // Ambre  : +15 % de portée
  FORCE:  { power: 0.35 },                // Grenat : +35 % de puissance (dégâts, ralentissement, recul, bouclier)
  QUICK:  { pace: 0.25 },                 // Jade   : +25 % de cadence (tirs, impulsions, recharge du bouclier)
  SKY:    { air: 0.50 },                  // Azur   : +50 % contre ce qui vole (et l'Épine le vise d'abord)
  SPLASH: { radius: 0.07, share: 0.4 },   // Onyx   : éclats autour de l'impact de l'Épine (40 % des dégâts par perle)

  // Plumes (une seule par talisman) : multiplicateurs
  slowMax: 0.92,          // force de ralentissement maximale (1 − slowFactor) : jamais d'arrêt complet
  FALCON:     { fireRate: 2, range: 1.3, damage: 1.5 },       // Épine : ne vise que ce qui vole (une mouche meurt déjà en 1 tir : tirs et portée comptent plus)
  WOODPECKER: { damage: 3, fireRate: 0.5 },                   // Épine : coups lourds, perce les carapaces
  OWL:        { strength: 1.7, range: 0.75 },                 // Ancre : presque à l'arrêt, portée réduite
  HERON:      { strength: 0.6, range: 1.6 },                  // Ancre : très large, ralentit moins
  SWALLOW:    { pushInterval: 0.5, pushDistance: 0.7 },       // Éventail : impulsions 2× plus fréquentes
  EAGLE:      { pushDistance: 2, damage: 3, pushInterval: 1.5 }, // Éventail : grand coup, plus lent
  SWAN:       { shield: 2, shieldRegen: 0.5 },                // Égide : bouclier double, recharge lente
  PEACOCK:    { burn: 6 },                                    // Égide : PV/s perdus par les maux qui mordent un organe protégé
};


// ============================================================
// PRESET : EASY
// Idéal pour tester le placement des talismans et observer
// les ennemis sans pression de temps.
// ============================================================
const EASY = {
  // ── Économie ───────────────────────────────────────────
  // (l'or de départ est donné par le niveau, voir src/levels/)
  waveBonus: 60,                // or gagné à la fin de chaque vague (sauf la dernière)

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
    HORNET: {                   // F.0 : volant lourd (maux du joueur seulement)
      hp:          25,
      speed:       0.03,
      bounty:      25,
      orbitStartRadius: 0.24,
      spiralRate:       0.003,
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

  // ── Pouvoirs des organes (E.6) ─────────────────────────
  powers: POWERS,

  // ── Perles et plumes des talismans (H.0) ───────────────
  beads: BEADS,
};


// ============================================================
// PRESET : NORMAL (valeurs de référence)
// ============================================================
const NORMAL = {
  waveBonus: 50,                // or gagné à la fin de chaque vague (sauf la dernière)
  enemyDamagePerSecond: 4,

  enemies: {
    ANT:    { hp: 20,  speed: 0.035, bounty: 10 },
    BEETLE: { hp: 50,  speed: 0.018, bounty: 25 },
    FLY:    { hp: 10,  speed: 0.05,  bounty: 15,
               orbitStartRadius: 0.22, spiralRate: 0.006 },
    HORNET: { hp: 32,  speed: 0.035, bounty: 28,     // F.0 : volant lourd (maux du joueur)
               orbitStartRadius: 0.25, spiralRate: 0.0045 },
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
  powers:  POWERS,
  beads:   BEADS,
};


// ============================================================
// PRESET : HARD
// Ennemis plus rapides et résistants, organes fragiles,
// talismans plus chers, spirale FLY accélérée.
// ============================================================
const HARD = {
  waveBonus: 40,                // or gagné à la fin de chaque vague (sauf la dernière)
  enemyDamagePerSecond: 7,

  enemies: {
    ANT:    { hp: 30,  speed: 0.055, bounty: 8  },
    BEETLE: { hp: 85,  speed: 0.028, bounty: 20 },
    FLY:    { hp: 18,  speed: 0.07,  bounty: 12,
               orbitStartRadius: 0.20, spiralRate: 0.011 },
    HORNET: { hp: 55,  speed: 0.05,  bounty: 22,
               orbitStartRadius: 0.24, spiralRate: 0.008 },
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
  powers:  POWERS,
  beads:   BEADS,
};


// ============================================================
// ► CHOIX ACTIF — change cette ligne pour switcher de preset
// ============================================================
export const BALANCE = NORMAL;
