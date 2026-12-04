// ============================================================
// maux.js — modèle de données d'un « mau » (E.2)
//
// Un mau = un archétype (comportement) + un dessin (apparence)
// + des options (menus déroulants) + un nom et une phrase de récit.
//
// Phase 1 : un mau par défaut par archétype, avec le dessin par défaut.
// Phase 2 : le bestiaire du joueur produira des maux avec son propre
//           dessin (image transparente), ses options, son nom et son récit.
// ============================================================

import { ARCHETYPES } from './archetypes.js';

/**
 * @typedef {object} Mau
 * @property {string} id
 * @property {string} archetype       Clé de ARCHETYPES
 * @property {object} options         Phase 2 : choix des menus déroulants (locomotion…)
 * @property {string|null} drawing    URL ou data URL du dessin ; null = dessin de l'archétype
 * @property {string|null} name       Phase 2 : nom donné par le joueur
 * @property {string|null} story      Phase 2 : « ce que ce mal représente »
 */

/** @returns {Mau} */
export function makeMau({ id, archetype, options = {}, drawing = null, name = null, story = null }) {
  return { id, archetype, options, drawing, name, story };
}

/** Un mau par défaut par archétype (phase 1). */
export const DEFAULT_MAUX = Object.fromEntries(
  Object.keys(ARCHETYPES).map(key => [key, makeMau({ id: key, archetype: key })])
);

/**
 * Accepte un identifiant (archétype ou mau par défaut) ou un objet Mau.
 * @returns {Mau|null}
 */
export function resolveMau(ref) {
  if (!ref) return null;
  if (typeof ref === 'string') return DEFAULT_MAUX[ref] ?? null;
  return ARCHETYPES[ref.archetype] ? ref : null;
}

/** Dessin effectif d'un mau (le sien, sinon celui de son archétype). */
export function mauDrawing(mau) {
  return mau.drawing ?? ARCHETYPES[mau.archetype]?.sprite ?? null;
}
