// ============================================================
// maux.js — modèle de données d'un « mau » (E.2, F.0)
//
// Un mau = un archétype (comportement) + un dessin (apparence)
// + des options (menus déroulants) + un nom et une phrase de récit.
//
// Phase 1 : un mau par défaut par archétype, avec le dessin par défaut.
// Phase 2 : le bestiaire du joueur (src/core/Bestiary.js) produit des maux
//           avec son propre dessin (image transparente), ses options,
//           son nom et son récit. L'archétype est DÉDUIT des options :
//           Déplacement (au sol / en l'air) + Corps (léger / lourd).
// Phase 3 : les niveaux reçus (G.5) apportent leurs maux dessinés, gardés
//           à part du bestiaire (src/core/LevelStores.js).
// ============================================================

import { ARCHETYPES } from './archetypes.js';
import { Bestiary } from '../core/Bestiary.js';
import { Received } from '../core/LevelStores.js';

/**
 * @typedef {object} MauOptions  Choix de la fiche du mal (F.3, F.4)
 * @property {'legs'|'wheels'|'treads'|'crawl'|'wings'|'rotor'|'hover'} move
 *           Appendice (cosmétique) ; il dit aussi si le mau est au sol ou en l'air
 * @property {'light'|'heavy'} body   Léger et rapide / lourd et résistant
 * @property {'S'|'M'|'L'} size       Taille (apparence seulement)
 * @property {{ length: 'short'|'medium'|'long' }} legs   4 pattes procédurales (LegRig)
 *
 * @typedef {object} Mau
 * @property {string} id
 * @property {string} archetype       Clé de ARCHETYPES (déduite des options pour un mal du bestiaire)
 * @property {MauOptions|object} options
 * @property {string|null} drawing    URL ou data URL du dessin ; null = dessin de l'archétype
 * @property {string|null} name       Nom donné par le joueur
 * @property {string|null} story      « Ce que ce mal représente »
 * @property {boolean} [inGame]       F.5 : remplace le dessin de son archétype dans les niveaux
 * @property {object|null} [source]   F.2 : { sheet, card, group, mm: { w, h } }
 */

/** Longueur du nom et de la phrase d'un mal (fiche F.3, niveaux reçus G.5). */
export const MAU_NAME_MAX  = 40;
export const MAU_STORY_MAX = 200;

/** Menus de la fiche du mal (F.3) : valeur → libellé. */
export const MOVE_OPTIONS = {
  ground: { legs: 'Pattes', wheels: 'Roues', treads: 'Chenilles', crawl: "Rien d'ajouté" },
  air:    { wings: 'Ailes de mouche', rotor: 'Hélice', hover: "Rien d'ajouté" },
};
export const BODY_OPTIONS = { light: 'Léger et rapide', heavy: 'Lourd et résistant' };
export const SIZE_OPTIONS = { S: 'Petit', M: 'Moyen', L: 'Grand' };
export const LEG_LENGTHS  = { short: 'Courtes', medium: 'Moyennes', long: 'Longues' };

/** Taille d'apparence (× taille de l'archétype). */
export const SIZE_SCALE = { S: 0.8, M: 1, L: 1.25 };

/** Options de départ selon l'archétype (groupe de la feuille, F.2). */
export function defaultOptions(archetype = 'ANT') {
  const air   = ARCHETYPES[archetype]?.locomotion === 'air';
  const heavy = archetype === 'BEETLE' || archetype === 'HORNET';
  return {
    move: air ? 'wings' : 'legs',
    body: heavy ? 'heavy' : 'light',
    size: 'M',
    legs: { length: 'medium' },
  };
}

/** Options complétées et bornées (une donnée abîmée ne doit pas casser le jeu). */
export function normalizeOptions(o = {}) {
  const d = defaultOptions();
  const moves = { ...MOVE_OPTIONS.ground, ...MOVE_OPTIONS.air };
  const legs = o.legs ?? {};
  return {
    move: o.move in moves ? o.move : d.move,
    body: o.body in BODY_OPTIONS ? o.body : d.body,
    size: o.size in SIZE_OPTIONS ? o.size : d.size,
    legs: { length: legs.length in LEG_LENGTHS ? legs.length : d.legs.length },
  };
}

/** Au sol ou en l'air, d'après l'appendice. */
export function isAirMove(move) { return move in MOVE_OPTIONS.air; }

/** Archétype déduit : sol + léger = fourmi, sol + lourd = scarabée, air + léger = mouche, air + lourd = frelon. */
export function deriveArchetype(options) {
  const o = normalizeOptions(options);
  if (isAirMove(o.move)) return o.body === 'heavy' ? 'HORNET' : 'FLY';
  return o.body === 'heavy' ? 'BEETLE' : 'ANT';
}

/** @returns {Mau} */
export function makeMau({ id, archetype, options = {}, drawing = null, name = null, story = null, inGame = false, source = null }) {
  return { id, archetype, options, drawing, name, story, inGame, source };
}

/** Un mau par défaut par archétype (phase 1). */
export const DEFAULT_MAUX = Object.fromEntries(
  Object.keys(ARCHETYPES).map(key => [key, makeMau({ id: key, archetype: key })])
);

/**
 * Accepte un identifiant (archétype, mau par défaut, mal du bestiaire ou
 * mal d'un niveau reçu) ou un objet Mau.
 * @returns {Mau|null}
 */
export function resolveMau(ref) {
  if (!ref) return null;
  if (typeof ref === 'string') {
    // Object.hasOwn : un niveau reçu qui citerait « constructor » ne trouve rien
    if (Object.hasOwn(DEFAULT_MAUX, ref)) return DEFAULT_MAUX[ref];
    return Bestiary.get(ref) ?? Received.getMau(ref) ?? null;
  }
  return ARCHETYPES[ref.archetype] ? ref : null;
}

/** Mau par défaut d'un archétype (pas un mal du joueur). */
export function isDefaultMau(mau) { return !!mau && Object.hasOwn(DEFAULT_MAUX, mau.id) && DEFAULT_MAUX[mau.id] === mau; }

/**
 * F.5 : mau qui apparaît vraiment. Un mau par défaut est remplacé par un mal
 * du bestiaire « en jeu » de son archétype, tiré au hasard ; sinon il reste.
 * Seulement dans les niveaux du jeu (G.1 : un niveau créé ou reçu montre
 * exactement les maux que son créateur a choisis).
 */
export function pickPlayed(mau, rand = Math.random) {
  if (!isDefaultMau(mau)) return mau;
  const mine = Bestiary.inGame(mau.archetype);
  return mine.length ? mine[Math.floor(rand() * mine.length)] : mau;
}

/** Dessin effectif d'un mau (le sien, sinon celui de son archétype). */
export function mauDrawing(mau) {
  return mau.drawing ?? ARCHETYPES[mau.archetype]?.sprite ?? null;
}

/** Nom affiché d'un mau. */
export function mauLabel(mau) {
  return mau?.name || ARCHETYPES[mau?.archetype]?.label || '';
}
