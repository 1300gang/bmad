// ============================================================
// levels/index.js — niveaux livrés avec le jeu (E.5)
//
// Pour ajouter un niveau : écrire level-0X.js (format dans
// levelFormat.js) et l'ajouter à la liste ci-dessous, dans l'ordre.
// Un niveau invalide est écarté avec ses erreurs dans la console.
// ============================================================

import { validateLevel } from './levelFormat.js';
import { resolveMau } from '../config/maux.js';
import { isTrialLevel } from './trialLevel.js';
import { MINE_PREFIX, RECEIVED_PREFIX } from '../core/LevelStores.js';
import level01 from './level-01.js';
import level02 from './level-02.js';
import level03 from './level-03.js';

/** Un mau de niveau est connu s'il désigne un archétype (phase 1) ou un mau du bestiaire. */
export const isKnownMau = (ref) => !!resolveMau(ref);

/** Niveaux valides, dans l'ordre de difficulté. */
export const LEVELS = [level01, level02, level03].filter((level) => {
  const errors = validateLevel(level, { isKnownMau });
  if (errors.length) console.error(`[BMAD] Niveau « ${level?.id} » écarté :\n- ${errors.join('\n- ')}`);
  return errors.length === 0;
});

/** @returns {import('./levelFormat.js').Level | null} */
export function findLevel(id) {
  return LEVELS.find(l => l.id === id) ?? null;
}

/** Niveau qui suit `id`, ou null pour le dernier. */
export function nextLevel(id) {
  const i = LEVELS.findIndex(l => l.id === id);
  return i >= 0 ? LEVELS[i + 1] ?? null : null;
}

/**
 * Genre d'un niveau (G.3), qui décide de la progression et des boutons de fin :
 *   - 'campaign' : un niveau du jeu (progression, niveau suivant, maux « en jeu » F.5)
 *   - 'trial'    : l'essai d'un mal (F.5), retour à sa fiche
 *   - 'mine'     : un niveau créé (G.3), la victoire le valide, retour à l'éditeur
 *   - 'received' : un niveau reçu (G.5), retour à la liste des niveaux
 * @returns {'campaign'|'trial'|'mine'|'received'}
 */
export function levelKind(level) {
  const id = level?.id ?? '';
  if (LEVELS.some(l => l.id === id)) return 'campaign';
  if (isTrialLevel(level)) return 'trial';
  if (id.startsWith(MINE_PREFIX)) return 'mine';
  if (id.startsWith(RECEIVED_PREFIX)) return 'received';
  return 'campaign';
}
