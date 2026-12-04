// ============================================================
// archetypes.js — les archétypes de maux (E.2)
//
// Un archétype fournit le COMPORTEMENT d'un mau : locomotion,
// statistiques, taille sur le visage et animation procédurale.
// Le dessin, lui, est libre et purement cosmétique (voir maux.js).
//
// Les valeurs numériques (hp, speed, bounty…) viennent de balance.js.
// ============================================================

import { BALANCE } from './balance.js';

/**
 * @typedef {object} Archetype
 * @property {string} id
 * @property {string} label          Nom affiché
 * @property {'ground'|'air'} locomotion
 * @property {number} size           Plus grand côté du dessin sur le visage (unités locales)
 * @property {string} sprite         Dessin par défaut
 * @property {number} color          Couleur des effets (mort, debug) et du rond de secours
 * @property {'trot'|'sway'|'buzz'} anim  Animation procédurale
 * @property {number} surfaceOffset  Décollement au-dessus de la peau (rampants)
 */

/** @type {Record<string, Archetype>} */
export const ARCHETYPES = {
  ANT: {
    id: 'ANT',
    label: 'Fourmi',
    locomotion: 'ground',
    size: 0.1,
    sprite: './assets/maux/ant.svg',
    color: 0xe0452f,
    anim: 'trot',
    surfaceOffset: 0.008,
    ...BALANCE.enemies.ANT,
  },
  BEETLE: {
    id: 'BEETLE',
    label: 'Scarabée',
    locomotion: 'ground',
    size: 0.14,
    sprite: './assets/maux/beetle.svg',
    color: 0x8b5cf6,
    anim: 'sway',
    surfaceOffset: 0.012,
    ...BALANCE.enemies.BEETLE,
  },
  FLY: {
    id: 'FLY',
    label: 'Mouche',
    locomotion: 'air',
    size: 0.1,
    sprite: './assets/maux/fly.svg',
    color: 0x22c3ee,
    anim: 'buzz',
    surfaceOffset: 0,
    ...BALANCE.enemies.FLY,
  },
  // F.0 : en l'air + lourd. Pas dans les niveaux livrés : maux du joueur (essai, phase 3)
  HORNET: {
    id: 'HORNET',
    label: 'Frelon',
    locomotion: 'air',
    size: 0.13,
    sprite: './assets/maux/fly.svg',
    color: 0xf5a524,
    anim: 'buzz',
    surfaceOffset: 0,
    ...BALANCE.enemies.HORNET,
  },
};

/** F.3 : ce que l'archétype change, en quelques mots (fiche du mal). */
export const ARCHETYPE_TRAITS = {
  ANT:    'rapide, fragile',
  BEETLE: 'lent, très résistant',
  FLY:    'vole autour de la tête, fragile',
  HORNET: 'vole, plus lent, résistant',
};

export const ARCHETYPE_LIST = Object.values(ARCHETYPES);

/**
 * Rendu des dessins de maux rampants (réglable en jeu : touche B ou bouton 🪧).
 *   'billboard' : dessin toujours face à la caméra, tête tournée vers le sens de
 *                 marche à l'écran, décollé de la peau : bien visible quand le mau
 *                 arrive par les bords du visage
 *   'flat'      : dessin posé à plat sur la peau comme un autocollant
 * Les mouches sont toujours face à la caméra.
 * Objet modifiable : GameManager.setDrawingStyle() le met à jour et le mémorise.
 */
export const DRAWING_STYLE = {
  crawlers: 'billboard',
  /** Face caméra : décollement du centre du dessin au-dessus de la peau (× taille) */
  billboardLift: 0.5,
};
