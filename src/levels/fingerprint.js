// ============================================================
// fingerprint.js — empreinte d'un niveau (G.3) et d'un texte (G.5)
//
// « Toute modification retire la validation » : la validation garde
// l'empreinte du niveau gagné. Un niveau est « traversé » tant que son
// empreinte n'a pas changé. Elle couvre tout le niveau (titre, textes,
// or, vagues…) ET l'archétype de chaque mal cité : changer le corps ou le
// déplacement d'un mal dans sa fiche change le jeu, donc la validation.
// Un nouveau dessin ou un nouveau nom ne change rien au jeu : pas cités.
// ============================================================

import { resolveMau } from '../config/maux.js';

/** JSON aux clés triées : deux niveaux égaux donnent le même texte, quel que soit l'ordre des clés. */
export function stableJson(v) {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort()
      .filter(k => v[k] !== undefined)
      .map(k => `${JSON.stringify(k)}:${stableJson(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v ?? null);
}

/** Hachage 53 bits (cyrb53), en base 36. Pas cryptographique : il dit seulement « a changé ». */
export function hashText(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * Empreinte d'un niveau : son contenu + l'archétype de chaque mal cité.
 * @param {import('./levelFormat.js').Level} level
 */
export function levelFingerprint(level) {
  const waves = (level?.waves ?? []).map(w => ({
    ...w,
    spawner: (w?.spawner ?? []).map(g => ({ ...g, maux: `${g.maux}@${resolveMau(g.maux)?.archetype ?? '?'}` })),
  }));
  return hashText(stableJson({ ...level, waves }));
}

/** Un niveau créé est-il traversé (gagné par son créateur, et pas modifié depuis) ? */
export function isValidated(rec) {
  return !!rec?.validated && rec.validated === levelFingerprint(rec.level);
}
