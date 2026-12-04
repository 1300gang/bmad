// ============================================================
// trialLevel.js — niveau d'essai d'un mal du bestiaire (F.5)
//
// « Essayer sur mon visage » (fiche du mal) : un petit niveau, au
// format habituel (levelFormat.js), avec ce mal seul. Il n'entre pas
// dans la progression : son id commence par `essai-`.
// ============================================================

import { ARCHETYPES } from '../config/archetypes.js';
import { validateLevel, LEVEL_LIMITS } from './levelFormat.js';

export const TRIAL_PREFIX = 'essai-';

/** Ce niveau est-il un essai (pas de progression, retour au bestiaire) ? */
export const isTrialLevel = (level) => typeof level?.id === 'string' && level.id.startsWith(TRIAL_PREFIX);

/**
 * @param {import('../config/maux.js').Mau} mau  Mal du bestiaire
 * @returns {import('./levelFormat.js').Level}
 */
export function makeTrialLevel(mau) {
  const label = ARCHETYPES[mau.archetype]?.label ?? 'Mal';
  const name  = (mau.name || label).slice(0, LEVEL_LIMITS.titleLength - 8);
  const heavy = mau.archetype === 'BEETLE' || mau.archetype === 'HORNET';
  const story = (mau.story ?? '').trim();
  const level = {
    version: 1,
    id: `${TRIAL_PREFIX}${mau.id}`.slice(0, LEVEL_LIMITS.idLength),
    title: `Essai : ${name}`,
    startingGold: 600, // essai : de quoi poser vite 4 à 6 talismans
    story: {
      intro: story ? `${name}.\n\n${story}` : `${name}.\n\nIl arrive. Montre-lui ton visage.`,
      chapters: { 2: 'Il revient, à plusieurs.' },
      outro: `${name} est reparti.\n\nTu peux le régler dans sa fiche, ou le mettre en jeu dans les niveaux.`,
    },
    waves: [
      // Doux : on vient voir son mal marcher, pas perdre
      { spawner: [{ maux: mau.id, count: heavy ? 2 : 4, delay: heavy ? 2.6 : 1.6 }] },
      { spawner: [{ maux: mau.id, count: heavy ? 4 : 7, delay: heavy ? 2.0 : 1.1 }] },
    ],
  };
  const errors = validateLevel(level);
  if (errors.length) console.warn('[BMAD] Niveau d’essai :', errors);
  return level;
}
