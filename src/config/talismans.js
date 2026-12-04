// ============================================================
// talismans.js — les talismans (E.3, remplace towerTypes.js)
//
// Un talisman = un NOYAU (sa fonction) + une APPARENCE.
//   - les règles (coût, portée, effet) viennent du noyau et de balance.js
//   - l'apparence (`look`) est purement cosmétique
// Modèle d'un talisman posé : { core, beads: [], feather: null, look }
// `beads` (perles) et `feather` (plume) restent vides en phase 1 : ils
// modifieront les règles en phase 4 (talismans combinatoires, roadmap § 4).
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

/**
 * Règles effectives d'un talisman. Phase 1 : celles du noyau.
 * Phase 4 : les perles et la plume viendront les modifier ici.
 */
export function talismanRules(model) {
  return TALISMANS[model.core];
}
