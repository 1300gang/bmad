// ============================================================
// levelFormat.js — format d'un niveau (E.5)
//
// Un niveau est un objet de DONNÉES, sérialisable en JSON : c'est ce
// que l'éditeur de niveau (phase 3) produira et ce que le partage
// transportera. Aucune fonction, aucune référence à un objet du jeu :
// JSON.parse(JSON.stringify(niveau)) redonne le même niveau.
//
// {
//   version: 1,                        // version du format (obligatoire)
//   id: 'level-01',                    // identifiant unique
//   title: 'Les premières fourmis',
//   author: 'Lou',                     // (facultatif, G.2) signature du créateur
//   startingGold: 350,                 // or de départ
//   story: {                           // textes de récit, tous facultatifs
//     intro: 'Ça a commencé…',         //   avant la première vague
//     chapters: { 3: 'Elles reviennent…' }, // avant la vague 3 (clé = numéro de vague, à partir de 2)
//     outro: 'Le calme, enfin.',       //   à la victoire
//   },
//   waves: [                           // au moins une vague
//     { spawner: [ { maux: 'ANT', count: 5, delay: 0.6 } ] },
//   ],
// }
//
// Groupe d'une vague (les groupes passent l'un après l'autre) :
//   maux  : phase 1 = un archétype ('ANT' | 'BEETLE' | 'FLY' | 'HORNET') ;
//           phase 2 = l'identifiant d'un mau du bestiaire ;
//           phase 3 = celui d'un mal d'un niveau reçu (G.5)
//   count : nombre de maux du groupe
//   delay : secondes entre deux apparitions dans le groupe
//   wait  : (facultatif) secondes d'attente avant le groupe
//
// Les textes sont du texte brut (jamais du HTML) : ils sont affichés
// avec textContent. Une ligne vide sépare deux paragraphes.
//
// Ce fichier ne dépend pas du jeu : la question « ce mau existe-t-il ? »
// est posée par l'appelant (option isKnownMau de validateLevel).
// ============================================================

/** Version actuelle du format. À incrémenter si le format change (avec une migration). */
export const LEVEL_FORMAT_VERSION = 1;

/** Bornes de validation : un niveau partagé vient peut-être d'un inconnu. */
export const LEVEL_LIMITS = {
  idLength:    64,
  titleLength: 80,
  authorLength: 40,
  textLength:  2000,
  gold:        100000,
  waves:       50,
  groups:      20,
  count:       200,
  delay:       60,    // s
  wait:        120,   // s
};

/**
 * @typedef {object} SpawnGroup
 * @property {string|object} maux   Archétype (phase 1) ou identifiant de mau du bestiaire
 * @property {number} count
 * @property {number} delay         Secondes entre deux apparitions
 * @property {number} [wait]        Secondes d'attente avant le groupe
 *
 * @typedef {object} Wave
 * @property {SpawnGroup[]} spawner
 *
 * @typedef {object} LevelStory
 * @property {string} [intro]
 * @property {Object<string, string>} [chapters]   Clé = numéro de la vague qui suit le texte (≥ 2)
 * @property {string} [outro]
 *
 * @typedef {object} Level
 * @property {number} version
 * @property {string} id
 * @property {string} title
 * @property {string} [author]                     Signature (G.2)
 * @property {number} startingGold
 * @property {LevelStory} [story]
 * @property {Wave[]} waves
 */

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isNumberIn = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/**
 * Vérifie un niveau. Ne modifie rien.
 * @param {any} level
 * @param {{ isKnownMau?: (ref: any) => boolean }} [opts]
 * @returns {string[]} erreurs lisibles (tableau vide = niveau valide)
 */
export function validateLevel(level, { isKnownMau = null } = {}) {
  const L = LEVEL_LIMITS;
  const errors = [];
  const err = (msg) => errors.push(msg);

  if (!isPlainObject(level)) return ['Le niveau doit être un objet.'];

  if (level.version !== LEVEL_FORMAT_VERSION) {
    err(`version : ${JSON.stringify(level.version)} au lieu de ${LEVEL_FORMAT_VERSION}.`);
  }
  if (typeof level.id !== 'string' || !level.id.trim() || level.id.length > L.idLength) {
    err(`id : texte non vide de ${L.idLength} caractères au plus.`);
  }
  if (typeof level.title !== 'string' || !level.title.trim() || level.title.length > L.titleLength) {
    err(`title : texte non vide de ${L.titleLength} caractères au plus.`);
  }
  if (level.author !== undefined && (typeof level.author !== 'string' || level.author.length > L.authorLength)) {
    err(`author : texte de ${L.authorLength} caractères au plus.`);
  }
  if (!Number.isInteger(level.startingGold) || !isNumberIn(level.startingGold, 0, L.gold)) {
    err(`startingGold : entier entre 0 et ${L.gold}.`);
  }

  // --- Vagues ---
  const waves = level.waves;
  if (!Array.isArray(waves) || waves.length === 0 || waves.length > L.waves) {
    err(`waves : liste de 1 à ${L.waves} vagues.`);
  } else {
    waves.forEach((wave, w) => {
      const where = `vague ${w + 1}`;
      const groups = wave?.spawner;
      if (!Array.isArray(groups) || groups.length === 0 || groups.length > L.groups) {
        err(`${where} : spawner doit contenir 1 à ${L.groups} groupes.`);
        return;
      }
      groups.forEach((g, i) => {
        const at = `${where}, groupe ${i + 1}`;
        if (!isPlainObject(g)) { err(`${at} : doit être un objet.`); return; }
        if (g.maux === undefined || g.maux === null || g.maux === '') err(`${at} : maux manquant.`);
        else if (isKnownMau && !isKnownMau(g.maux)) err(`${at} : mau inconnu ${JSON.stringify(g.maux)}.`);
        if (!Number.isInteger(g.count) || !isNumberIn(g.count, 1, L.count)) err(`${at} : count entier entre 1 et ${L.count}.`);
        if (!isNumberIn(g.delay, 0, L.delay)) err(`${at} : delay entre 0 et ${L.delay} s.`);
        if (g.wait !== undefined && !isNumberIn(g.wait, 0, L.wait)) err(`${at} : wait entre 0 et ${L.wait} s.`);
      });
    });
  }

  // --- Récit ---
  const story = level.story;
  if (story !== undefined) {
    if (!isPlainObject(story)) {
      err('story : doit être un objet.');
    } else {
      for (const key of ['intro', 'outro']) {
        const t = story[key];
        if (t !== undefined && (typeof t !== 'string' || t.length > L.textLength)) {
          err(`story.${key} : texte de ${L.textLength} caractères au plus.`);
        }
      }
      const chapters = story.chapters;
      if (chapters !== undefined) {
        if (!isPlainObject(chapters)) {
          err('story.chapters : doit être un objet { numéro de vague: texte }.');
        } else {
          const n = Array.isArray(waves) ? waves.length : 0;
          for (const [key, text] of Object.entries(chapters)) {
            const wave = Number(key);
            if (!Number.isInteger(wave) || wave < 2 || wave > n) {
              err(`story.chapters : clé « ${key} » invalide (numéro de vague entre 2 et ${n} ; avant la vague 1, c'est intro).`);
            }
            if (typeof text !== 'string' || text.length > L.textLength) {
              err(`story.chapters[${key}] : texte de ${L.textLength} caractères au plus.`);
            }
          }
        }
      }
    }
  }

  return errors;
}

/** Texte de récit à montrer AVANT la vague `waveNumber` (1, 2, …), ou ''. */
export function chapterText(level, waveNumber) {
  if (waveNumber <= 1) return level.story?.intro ?? '';
  return level.story?.chapters?.[waveNumber] ?? '';
}

/** Nombre total de maux d'une vague. */
export function waveSize(wave) {
  return (wave?.spawner ?? []).reduce((sum, g) => sum + (g.count ?? 0), 0);
}

/**
 * Composition d'une vague, maux identiques regroupés, dans l'ordre d'arrivée.
 * @returns {{ maux: any, count: number }[]}
 */
export function waveComposition(wave) {
  const out = [];
  for (const g of wave?.spawner ?? []) {
    const key = JSON.stringify(g.maux);
    const found = out.find(e => JSON.stringify(e.maux) === key);
    if (found) found.count += g.count;
    else out.push({ maux: g.maux, count: g.count });
  }
  return out;
}
