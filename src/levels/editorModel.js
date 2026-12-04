// ============================================================
// editorModel.js — opérations de l'éditeur de niveau (G.1, G.2)
//
// L'éditeur travaille DIRECTEMENT sur un niveau au format E.5
// (levelFormat.js) : ce qui est enregistré est jouable et partageable
// tel quel. Ce fichier ne touche pas au DOM.
//
// Textes de récit (G.2) : le niveau se lit comme il se joue,
//   Ouverture (story.intro) → Vague 1 → texte → Vague 2 → … → Fin (story.outro)
// Le texte entre deux vagues est story.chapters[n] (lu avant la vague n ≥ 2).
// Il reste à sa place quand on réordonne les vagues : c'est le texte
// « entre la 2e et la 3e vague », quelle que soit la vague qui y est.
// Supprimer une vague retire le texte qui la précède (pour la première,
// celui qui la suit) ; les suivants remontent d'un cran.
// ============================================================

import { LEVEL_FORMAT_VERSION } from './levelFormat.js';

/** Bornes de l'éditeur (plus serrées que celles du format, LEVEL_LIMITS). */
export const EDITOR_LIMITS = {
  waves:    20,
  groups:   8,
  count:    50,
  goldMin:  100,
  goldMax:  2000,
  goldStep: 50,
};

/** Rythme d'un groupe = `delay` du format (secondes entre deux maux). */
export const RHYTHMS = [
  { delay: 2.5,  label: 'Très lent' },
  { delay: 1.6,  label: 'Lent' },
  { delay: 1.0,  label: 'Normal' },
  { delay: 0.6,  label: 'Rapide' },
  { delay: 0.35, label: 'Nuée' },
];

/** Attente avant un groupe = `wait` du format (secondes). */
export const WAITS = [
  { wait: 0, label: 'Aucune' },
  { wait: 1, label: '1 s' },
  { wait: 2, label: '2 s' },
  { wait: 4, label: '4 s' },
  { wait: 8, label: '8 s' },
];

/** Le choix le plus proche d'une valeur (un niveau peut venir d'ailleurs). */
export function nearest(list, key, value) {
  return list.reduce((best, it) => Math.abs(it[key] - value) < Math.abs(best[key] - value) ? it : best, list[0]);
}

const clampInt = (v, min, max) => Math.max(min, Math.min(max, Math.round(v)));

/** Un groupe de maux neuf. */
export function newGroup(mauRef = 'ANT', count = 5) {
  return { maux: mauRef, count, delay: 1.0 };
}

/** Un niveau neuf : une vague de 5 maux, 400 d'or. */
export function newLevel(id, mauRef = 'ANT', title = 'Mon niveau') {
  return {
    version: LEVEL_FORMAT_VERSION,
    id,
    title,
    startingGold: 400,
    story: {},
    waves: [{ spawner: [newGroup(mauRef)] }],
  };
}

// ------------------------------------------------------------
// Textes (G.2)
// ------------------------------------------------------------

/** @typedef {'intro'|'outro'|number} TextSlot  number = avant la vague n (≥ 2) */

export function getText(level, slot) {
  if (slot === 'intro' || slot === 'outro') return level.story?.[slot] ?? '';
  return level.story?.chapters?.[slot] ?? '';
}

/** Écrit un texte ; vide (ou que des espaces), il est retiré du niveau. */
export function setText(level, slot, text) {
  level.story ??= {};
  const empty = !String(text ?? '').trim();
  if (slot === 'intro' || slot === 'outro') {
    if (empty) delete level.story[slot]; else level.story[slot] = text;
    return;
  }
  const chapters = level.story.chapters ?? {};
  if (empty) delete chapters[slot]; else chapters[slot] = text;
  if (Object.keys(chapters).length) level.story.chapters = chapters;
  else delete level.story.chapters;
}

/** Décale les chapitres : chaque clé k devient map(k) (null = retiré). */
function remapChapters(level, map) {
  const old = level.story?.chapters;
  if (!old) return;
  const next = {};
  for (const [key, text] of Object.entries(old)) {
    const k = map(Number(key));
    if (k != null) next[k] = text;
  }
  if (Object.keys(next).length) level.story.chapters = next;
  else delete level.story.chapters;
}

/** Signature (G.2) : vide, elle est retirée. */
export function setAuthor(level, text) {
  if (String(text ?? '').trim()) level.author = text;
  else delete level.author;
}

// ------------------------------------------------------------
// Vagues (G.1)
// ------------------------------------------------------------

export function canAddWave(level) { return level.waves.length < EDITOR_LIMITS.waves; }

/** Ajoute une vague à la fin, avec le premier mal de la dernière vague. */
export function addWave(level) {
  if (!canAddWave(level)) return false;
  const last = level.waves[level.waves.length - 1];
  level.waves.push({ spawner: [newGroup(last?.spawner?.[0]?.maux ?? 'ANT')] });
  return true;
}

/** Duplique la vague i juste après elle. Le texte qui suivait la vague i suit maintenant la copie. */
export function duplicateWave(level, i) {
  if (!canAddWave(level) || !level.waves[i]) return false;
  level.waves.splice(i + 1, 0, structuredClone(level.waves[i]));
  const n = i + 1;                       // numéro de la vague dupliquée
  remapChapters(level, k => (k > n ? k + 1 : k));
  return true;
}

/** Échange la vague i avec sa voisine (dir = -1 : monter, +1 : descendre). Les textes restent en place. */
export function moveWave(level, i, dir) {
  const j = i + dir;
  if (!level.waves[i] || !level.waves[j]) return false;
  [level.waves[i], level.waves[j]] = [level.waves[j], level.waves[i]];
  return true;
}

/** Numéro du chapitre retiré avec la vague i (celui qui la précède ; pour la première, celui qui la suit). */
export function chapterRemovedWith(i) { return i === 0 ? 2 : i + 1; }

/** Supprime la vague i (jamais la dernière qui reste) et le texte qui va avec. */
export function removeWave(level, i) {
  if (level.waves.length <= 1 || !level.waves[i]) return false;
  level.waves.splice(i, 1);
  const gone = chapterRemovedWith(i);
  remapChapters(level, k => (k === gone ? null : k > gone ? k - 1 : k));
  return true;
}

// ------------------------------------------------------------
// Groupes d'une vague (G.1)
// ------------------------------------------------------------

export function canAddGroup(wave) { return wave.spawner.length < EDITOR_LIMITS.groups; }

/** Ajoute un groupe à la vague (même mal que le dernier groupe, par défaut). */
export function addGroup(wave, mauRef) {
  if (!canAddGroup(wave)) return false;
  const last = wave.spawner[wave.spawner.length - 1];
  wave.spawner.push({ ...newGroup(mauRef ?? last?.maux ?? 'ANT'), wait: 2 });
  return true;
}

export function removeGroup(wave, g) {
  if (wave.spawner.length <= 1) return false;
  wave.spawner.splice(g, 1);
  return true;
}

export function setCount(group, count) { group.count = clampInt(count, 1, EDITOR_LIMITS.count); }

export function setWait(group, wait) {
  if (wait > 0) group.wait = wait; else delete group.wait;
}

export function setGold(level, gold) {
  const { goldMin, goldMax, goldStep } = EDITOR_LIMITS;
  level.startingGold = clampInt(Math.round(gold / goldStep) * goldStep, goldMin, goldMax);
}

// ------------------------------------------------------------
// Maux cités
// ------------------------------------------------------------

/** Identifiants des maux cités par le niveau, dans l'ordre d'arrivée, sans doublon. */
export function mauRefs(level) {
  const refs = new Set();
  for (const w of level?.waves ?? []) for (const g of w?.spawner ?? []) if (typeof g.maux === 'string') refs.add(g.maux);
  return [...refs];
}

export function usesMau(level, ref) { return mauRefs(level).includes(ref); }

/** Remplace un mal par un autre dans tout le niveau. @returns {boolean} changé */
export function replaceMauRef(level, from, to) {
  let changed = false;
  for (const w of level.waves) for (const g of w.spawner) if (g.maux === from) { g.maux = to; changed = true; }
  return changed;
}
