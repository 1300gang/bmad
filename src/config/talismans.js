// ============================================================
// talismans.js — les talismans (E.3, remplace towerTypes.js)
//
// Un talisman = un NOYAU (sa fonction) + une APPARENCE.
//   - les règles (coût, portée, effet) viennent du noyau et de balance.js
//   - l'apparence (`look`) est purement cosmétique
// Modèle d'un talisman posé : { core, beads: [], feather: null, look }
// H.0 (phase 4, talismans combinatoires, roadmap § 4) : `beads` = perles
// enfilées sur le cordon (dans l'ordre), `feather` = plume au bout (ou null).
// Elles modifient les règles : voir talismanRules().
//
// Noms affichés provisoires, à valider.
// ============================================================

import { BALANCE } from './balance.js';

/** Couleurs des bijoux : remplissage + liseré sombre (lisible sur la peau). */
export const METALS = {
  gold:  { fill: 0xd9a441, rim: 0x4a2f08 },
  ivory: { fill: 0xf4ecda, rim: 0x4d3d28 },
};

/**
 * @typedef {object} TalismanCore
 * @property {'ATTACK'|'SLOW'|'PUSH'|'PROTECT'} id
 * @property {string} label    Nom affiché
 * @property {string} verb     Fonction en un verbe (bouton)
 * @property {{ shape: 'thorn'|'ripple'|'fan'|'aegis', metal: 'gold'|'ivory' }} look  Apparence par défaut
 * @property {number} fxColor  Couleur des effets (portée, tir, aura, bouclier)
 * @property {number} cost
 * @property {number} range    Portée (unités visage, largeur du visage ≈ 1)
 */

/** @type {Record<string, TalismanCore>} */
export const TALISMANS = {
  ATTACK: {
    id: 'ATTACK',
    label: 'Épine',
    verb: 'attaquer',
    look: { shape: 'thorn', metal: 'gold' },
    fxColor: 0xffb02e,
    ...BALANCE.talismans.ATTACK,
  },
  SLOW: {
    id: 'SLOW',
    label: 'Ancre',
    verb: 'ralentir',
    look: { shape: 'ripple', metal: 'ivory' },
    fxColor: 0x4fb4ff,
    ...BALANCE.talismans.SLOW,
  },
  PUSH: {
    id: 'PUSH',
    label: 'Éventail',
    verb: 'repousser',
    look: { shape: 'fan', metal: 'gold' },
    fxColor: 0xfff0c0,
    ...BALANCE.talismans.PUSH,
  },
  PROTECT: {
    id: 'PROTECT',
    label: 'Égide',
    verb: 'protéger',
    look: { shape: 'aegis', metal: 'ivory' },
    fxColor: 0x9ff3ff,
    ...BALANCE.talismans.PROTECT,
  },
};

/** Ordre des boutons */
export const TALISMAN_LIST = Object.values(TALISMANS);

/**
 * Nouveau talisman (modèle de données, phase 2+ : sauvegardable et partageable).
 * @param {string} core  'ATTACK' | 'SLOW' | 'PUSH' | 'PROTECT'
 * @param {object} [look]  Apparence personnalisée (fusionnée avec celle du noyau)
 */
export function makeTalisman(core, look = {}) {
  return { core, beads: [], feather: null, look: { ...TALISMANS[core].look, ...look } };
}

// ============================================================
// H.0 — Perles et plumes (talismans combinatoires)
// Les chiffres sont dans balance.js (BALANCE.beads) ; ici : noms,
// couleurs, talismans concernés et effet en quelques mots.
// ============================================================

const B = BALANCE.beads;
const ALL_CORES = ['ATTACK', 'SLOW', 'PUSH', 'PROTECT'];
/** Nombre à la française : 2.5 → « 2,5 » */
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const pct = (n) => `${Math.round(n * 100)} %`;
/** Longueur en cm, à 1 décimale */
const cm = (n) => `${String(Math.round(n * 10) / 10).replace('.', ',')} cm`;

/**
 * @typedef {object} BeadDef
 * @property {string} id
 * @property {string} label       Nom court (Ambre)
 * @property {string} fullLabel   Perle d'ambre
 * @property {number} color
 * @property {string[]} cores     Talismans sur lesquels elle s'enfile
 * @property {(core: string) => string} effect  Effet en quelques mots, selon le talisman
 */

/** @type {Record<string, BeadDef>} */
export const BEADS = {
  REACH: {
    id: 'REACH', label: 'Ambre', fullLabel: 'Perle d’ambre', color: 0xf2a33a, cores: ALL_CORES,
    effect: () => `+${pct(B.REACH.range)} de portée`,
  },
  FORCE: {
    id: 'FORCE', label: 'Grenat', fullLabel: 'Perle de grenat', color: 0xb3203a, cores: ALL_CORES,
    effect: (core) => ({
      ATTACK:  `+${pct(B.FORCE.power)} de dégâts`,
      SLOW:    `ralentit ${pct(B.FORCE.power)} plus fort`,
      PUSH:    `+${pct(B.FORCE.power)} de recul et de dégâts`,
      PROTECT: `+${pct(B.FORCE.power)} de bouclier`,
    })[core],
  },
  QUICK: {
    id: 'QUICK', label: 'Jade', fullLabel: 'Perle de jade', color: 0x2fb36e, cores: ['ATTACK', 'PUSH', 'PROTECT'],
    effect: (core) => ({
      ATTACK:  `+${pct(B.QUICK.pace)} de tirs`,
      PUSH:    `impulsions ${pct(B.QUICK.pace)} plus fréquentes`,
      PROTECT: `recharge ${pct(B.QUICK.pace)} plus rapide`,
    })[core],
  },
  SKY: {
    id: 'SKY', label: 'Azur', fullLabel: 'Perle d’azur', color: 0x3d8bff, cores: ['ATTACK', 'SLOW', 'PUSH'],
    effect: (core) => core === 'ATTACK'
      ? `vise d’abord ce qui vole (+${pct(B.SKY.air)})`
      : `+${pct(B.SKY.air)} sur ce qui vole`,
  },
  SPLASH: {
    id: 'SPLASH', label: 'Onyx', fullLabel: 'Perle d’onyx', color: 0x2b2730, cores: ['ATTACK'],
    effect: () => `ses tirs éclatent autour (${pct(B.SPLASH.share)})`,
  },
};
export const BEAD_LIST = Object.values(BEADS);

/**
 * @typedef {object} FeatherDef
 * @property {string} id
 * @property {string} label       Nom court (Faucon)
 * @property {string} fullLabel   Plume de faucon
 * @property {string} core        Le talisman qui la porte
 * @property {number} color       Couleur de la plume
 * @property {{ len: number, width: number, fork?: boolean, eye?: number, bars?: number }} shape
 * @property {string} effect
 */

/** @type {Record<string, FeatherDef>} */
export const FEATHERS = {
  FALCON: {
    id: 'FALCON', label: 'Faucon', fullLabel: 'Plume de faucon', core: 'ATTACK',
    color: 0xa86a32, shape: { len: 1, width: 0.32, bars: 0x4a2a12 },
    effect: `que ce qui vole : tirs ×${num(B.FALCON.fireRate)}, portée +${pct(B.FALCON.range - 1)}`,
  },
  WOODPECKER: {
    id: 'WOODPECKER', label: 'Pic', fullLabel: 'Plume de pic', core: 'ATTACK',
    color: 0xd23b2a, shape: { len: 0.8, width: 0.3, bars: 0x1d1d1d },
    effect: `dégâts ×${num(B.WOODPECKER.damage)}, tirs ÷${num(1 / B.WOODPECKER.fireRate)} (carapaces)`,
  },
  OWL: {
    id: 'OWL', label: 'Chouette', fullLabel: 'Plume de chouette', core: 'SLOW',
    color: 0xcdb48a, shape: { len: 0.85, width: 0.42, bars: 0x7a5c3a },
    effect: `ralentit presque à l’arrêt, portée −${pct(1 - B.OWL.range)}`,
  },
  HERON: {
    id: 'HERON', label: 'Héron', fullLabel: 'Plume de héron', core: 'SLOW',
    color: 0xa9bccd, shape: { len: 1.3, width: 0.22 },
    effect: `portée ×${num(B.HERON.range)}, ralentit moins`,
  },
  SWALLOW: {
    id: 'SWALLOW', label: 'Hirondelle', fullLabel: 'Plume d’hirondelle', core: 'PUSH',
    color: 0x22305a, shape: { len: 1.1, width: 0.3, fork: true },
    effect: `impulsions ×${num(1 / B.SWALLOW.pushInterval)}, recul −${pct(1 - B.SWALLOW.pushDistance)}`,
  },
  EAGLE: {
    id: 'EAGLE', label: 'Aigle', fullLabel: 'Plume d’aigle', core: 'PUSH',
    color: 0x6b4423, shape: { len: 1.15, width: 0.4, bars: 0xe8dcc0 },
    effect: `recul ×${num(B.EAGLE.pushDistance)}, dégâts ×${num(B.EAGLE.damage)}, plus lent`,
  },
  SWAN: {
    id: 'SWAN', label: 'Cygne', fullLabel: 'Plume de cygne', core: 'PROTECT',
    color: 0xfbfaf4, shape: { len: 1, width: 0.42 },
    effect: `bouclier ×${num(B.SWAN.shield)}, recharge ÷${num(1 / B.SWAN.shieldRegen)}`,
  },
  PEACOCK: {
    id: 'PEACOCK', label: 'Paon', fullLabel: 'Plume de paon', core: 'PROTECT',
    color: 0x1aa39a, shape: { len: 1.25, width: 0.34, eye: 0x1b3f9e },
    effect: `brûle les maux qui mordent (${num(B.PEACOCK.burn)} PV/s)`,
  },
};
export const FEATHER_LIST = Object.values(FEATHERS);

/** Perles qui s'enfilent sur ce talisman. @param {string} core */
export function beadsFor(core) { return BEAD_LIST.filter(b => b.cores.includes(core)); }
/** Les 2 plumes de ce talisman. @param {string} core */
export function feathersFor(core) { return FEATHER_LIST.filter(f => f.core === core); }

/** Perles maximum sur le cordon, selon la zone de l'emplacement (front, joue, menton). */
export function cordCapacity(zone) { return B.capacity[zone] ?? 3; }

const round5 = (n) => Math.max(5, Math.round(n / 5) * 5);
/** Prix de la PROCHAINE perle : monte avec la longueur du cordon. */
export function beadPrice(model) {
  return round5(TALISMANS[model.core].cost * B.beadShare * (1 + B.beadGrowth * model.beads.length));
}
/** Prix d'une plume. */
export function featherPrice(model) {
  return round5(TALISMANS[model.core].cost * B.featherShare);
}

/**
 * Pourquoi cette perle / plume ne peut pas être ajoutée (sans parler d'or), ou null.
 * @param {object} model   modèle du talisman
 * @param {string} zone    zone de l'emplacement
 * @param {{ kind: 'bead'|'feather', id: string }} item
 */
export function threadBlocker(model, zone, item) {
  if (item.kind === 'bead') {
    if (!BEADS[item.id]?.cores.includes(model.core)) return 'pas pour ce talisman';
    if (model.beads.length >= cordCapacity(zone)) return 'cordon plein';
  } else {
    if (FEATHERS[item.id]?.core !== model.core) return 'pas pour ce talisman';
    if (model.feather) return 'déjà une plume';
  }
  return null;
}

/** Prix d'une perle ou d'une plume pour ce talisman. */
export function itemPrice(model, item) {
  return item.kind === 'bead' ? beadPrice(model) : featherPrice(model);
}

/** Copie du modèle avec la perle / la plume en plus (aperçu « après »). */
export function withItem(model, item) {
  return item.kind === 'bead'
    ? { ...model, beads: [...model.beads, item.id] }
    : { ...model, feather: item.id };
}

/**
 * Règles effectives d'un talisman : celles du noyau, modifiées par les
 * perles (additionnées par type) puis par la plume (multiplicateurs).
 * Sans perle ni plume : l'objet du noyau lui-même (comme en phase 1).
 *
 * Champs ajoutés (H.0) :
 *   airMult   multiplicateur contre ce qui vole (Épine, Éventail)
 *   airFirst  l'Épine vise d'abord ce qui vole (Azur)
 *   airOnly   l'Épine ne vise que ce qui vole (Faucon)
 *   splash    { radius, share } : éclats autour de l'impact (Onyx)
 *   slowFactorAir  ralentissement de ce qui vole (Ancre + Azur)
 *   burn      PV/s perdus par les maux qui mordent un organe couvert (Égide + Paon)
 */
export function talismanRules(model) {
  const core = TALISMANS[model.core];
  if (!model.beads?.length && !model.feather) return core;

  const n = { REACH: 0, FORCE: 0, QUICK: 0, SKY: 0, SPLASH: 0 };
  for (const id of model.beads) if (id in n) n[id]++;
  const f = (model.feather && B[model.feather]) || {};
  const power = 1 + B.FORCE.power * n.FORCE;
  const pace  = 1 + B.QUICK.pace  * n.QUICK;
  const air   = 1 + B.SKY.air     * n.SKY;

  const r = {
    ...core,
    beads: [...model.beads], feather: model.feather ?? null,
    airMult: 1, airFirst: false, airOnly: false, splash: null, burn: 0,
    range: core.range * (1 + B.REACH.range * n.REACH) * (f.range ?? 1),
  };
  switch (core.id) {
    case 'ATTACK':
      r.damage   = core.damage   * power * (f.damage ?? 1);
      r.fireRate = core.fireRate * pace  * (f.fireRate ?? 1);
      r.airMult  = air;
      r.airOnly  = model.feather === 'FALCON';
      r.airFirst = n.SKY > 0 || r.airOnly;
      if (n.SPLASH) r.splash = { radius: B.SPLASH.radius, share: Math.min(1, B.SPLASH.share * n.SPLASH) };
      break;
    case 'SLOW': {
      const strength = (1 - core.slowFactor) * power * (f.strength ?? 1);
      r.slowFactor    = 1 - Math.min(B.slowMax, strength);
      r.slowFactorAir = 1 - Math.min(B.slowMax, strength * air);
      break;
    }
    case 'PUSH':
      r.pushDistance = core.pushDistance * power * (f.pushDistance ?? 1);
      r.damage       = core.damage       * power * (f.damage ?? 1);
      r.pushInterval = core.pushInterval / pace  * (f.pushInterval ?? 1);
      r.airMult      = air;
      break;
    case 'PROTECT':
      r.shield      = core.shield      * power * (f.shield ?? 1);
      r.shieldRegen = core.shieldRegen * pace  * (f.shieldRegen ?? 1);
      r.regenDelay  = core.regenDelay  / pace;
      r.burn        = f.burn ?? 0;
      break;
  }
  return r;
}

/** Largeur d'un visage en cm : les portées s'affichent en cm, sur sa propre peau. */
const FACE_CM = 14;

/**
 * H.2 : chiffres d'un talisman, pour le fil (avant → après).
 * `none` = valeur sans perle ni plume, pour une ligne qui n'existait pas avant.
 * @returns {{ key: string, label: string, text: string, none?: string }[]}
 */
export function rulesStats(r) {
  const out = [{ key: 'range', label: 'Portée', text: cm(r.range * FACE_CM) }];
  const add = (key, label, text, none) => out.push({ key, label, text, none });
  switch (r.id) {
    case 'ATTACK':
      add('damage', 'Dégâts', num(r.damage));
      add('rate', 'Tirs', `${num(r.fireRate)}/s`);
      if (r.airOnly)     add('target', 'Cible', 'ce qui vole', 'tout');
      if (r.airMult > 1) add('air', 'Volants', `×${num(r.airMult)}`, '×1');
      if (r.splash)      add('splash', 'Éclats', pct(r.splash.share), '0 %');
      break;
    case 'SLOW':
      add('slow', 'Ralentit', `−${pct(1 - r.slowFactor)}`);
      if ((r.slowFactorAir ?? r.slowFactor) !== r.slowFactor) add('air', 'Volants', `−${pct(1 - r.slowFactorAir)}`, `−${pct(1 - r.slowFactor)}`);
      break;
    case 'PUSH':
      add('push', 'Recul', cm(r.pushDistance * FACE_CM));
      add('damage', 'Dégâts', num(r.damage));
      add('rate', 'Toutes les', `${num(r.pushInterval)} s`);
      if (r.airMult > 1) add('air', 'Volants', `×${num(r.airMult)}`, '×1');
      break;
    case 'PROTECT':
      add('shield', 'Bouclier', `${num(r.shield)} PV`);
      add('regen', 'Recharge', `${num(r.shieldRegen)} PV/s`);
      if (r.burn > 0) add('burn', 'Brûlure', `${num(r.burn)} PV/s`, '0');
      break;
  }
  return out;
}
