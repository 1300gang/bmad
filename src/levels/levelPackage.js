// ============================================================
// levelPackage.js — un niveau dans un fichier, à envoyer et à ouvrir (G.4, G.5)
//
// Fichier `titre-du-niveau.ftd.json` (JSON lisible) :
// {
//   ftd: 'level',                 // « ceci est un niveau de Face Tower Defence »
//   version: 1,                   // version du fichier (PACKAGE_VERSION)
//   level: { … },                 // le niveau, format E.5 (levelFormat.js)
//   maux: [                       // les maux dessinés qu'il cite (pas les maux du jeu)
//     { id, options, drawing, name, story },   // drawing = image PNG en data URL
//   ],
//   sent: '2026-12-04',           // date d'envoi (indicative)
// }
//
// Rien d'autre ne part : ni la progression, ni le bestiaire entier, ni,
// bien sûr, la moindre image du visage (décision 6).
//
// À l'ouverture, on ne croit pas le fichier sur parole (il vient peut-être
// d'un inconnu) : tout est vérifié et borné, les archétypes sont recalculés
// à partir des options, les identifiants sont refaits (`r-…`, `r-…~1`) pour
// ne jamais se mélanger au bestiaire du joueur.
// ============================================================

import { validateLevel, LEVEL_FORMAT_VERSION } from './levelFormat.js';
import { mauRefs } from './editorModel.js';
import { stableJson, hashText } from './fingerprint.js';
import {
  resolveMau, isDefaultMau, normalizeOptions, deriveArchetype, makeMau,
  DEFAULT_MAUX, MAU_NAME_MAX, MAU_STORY_MAX,
} from '../config/maux.js';
import { newReceivedId } from '../core/LevelStores.js';

export const PACKAGE_KIND    = 'level';
export const PACKAGE_VERSION = 1;

/** Bornes d'un fichier reçu. */
export const PACKAGE_LIMITS = {
  fileBytes:    8 * 1024 * 1024,   // un niveau avec 10 maux pèse ~0,5 Mo
  maux:         40,
  drawingChars: 1_000_000,         // ~750 Ko d'image (les dessins scannés font 20 à 60 Ko)
  drawingPx:    2048,              // plus grand côté d'un dessin
};

/** Erreur lisible par le joueur (message en français, sans détail technique). */
export class PackageError extends Error {}

// ------------------------------------------------------------
// Envoyer (G.4)
// ------------------------------------------------------------

/** Le paquet d'un niveau : le niveau + les maux dessinés qu'il cite. */
export function buildPackage(level) {
  const maux = [];
  for (const ref of mauRefs(level)) {
    const m = resolveMau(ref);
    if (!m || isDefaultMau(m)) continue;
    maux.push({
      id: m.id,
      options: normalizeOptions(m.options),
      drawing: m.drawing,
      name: m.name || null,
      story: m.story || null,
    });
  }
  return {
    ftd: PACKAGE_KIND,
    version: PACKAGE_VERSION,
    level: structuredClone(level),
    maux,
    sent: new Date().toISOString().slice(0, 10),
  };
}

/** Texte du fichier (JSON indenté : il doit pouvoir s'ouvrir et se lire). */
export function packageText(level) {
  return JSON.stringify(buildPackage(level), null, 2);
}

/** Nom du fichier : le titre sans accents ni signes (« la-nuee.ftd.json »). */
export function packageFileName(level) {
  const slug = String(level?.title ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40).replace(/-+$/, '');
  return `${slug || 'niveau'}.ftd.json`;
}

/** Le fichier à envoyer. */
export function packageFile(level) {
  return new File([packageText(level)], packageFileName(level), { type: 'application/json' });
}

// ------------------------------------------------------------
// Ouvrir (G.5)
// ------------------------------------------------------------

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const DRAWING_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const clampText = (v, max) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : null);

/** L'image se décode-t-elle, à une taille raisonnable ? */
function checkImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    const timer = setTimeout(() => resolve(false), 5000);
    img.onload = () => {
      clearTimeout(timer);
      const w = img.naturalWidth, h = img.naturalHeight;
      resolve(w > 0 && h > 0 && w <= PACKAGE_LIMITS.drawingPx && h <= PACKAGE_LIMITS.drawingPx);
    };
    img.onerror = () => { clearTimeout(timer); resolve(false); };
    img.src = src;
  });
}

/** Copie du niveau avec seulement les champs connus du format E.5 (déjà validé). */
function cleanLevel(level) {
  const out = {
    version: level.version,
    id: level.id,
    title: level.title,
    startingGold: level.startingGold,
    waves: level.waves.map(w => ({
      spawner: w.spawner.map(g => {
        const group = { maux: g.maux, count: g.count, delay: g.delay };
        if (g.wait !== undefined) group.wait = g.wait;
        return group;
      }),
    })),
  };
  if (typeof level.author === 'string' && level.author.trim()) out.author = level.author;
  const s = level.story;
  if (isPlainObject(s)) {
    out.story = {};
    if (typeof s.intro === 'string') out.story.intro = s.intro;
    if (isPlainObject(s.chapters)) out.story.chapters = { ...s.chapters };
    if (typeof s.outro === 'string') out.story.outro = s.outro;
  }
  return out;
}

/**
 * Lit et vérifie un fichier de niveau.
 * @param {string} text  Contenu du fichier
 * @returns {Promise<{ id: string, level: object, maux: object[], origin: string }>}
 *          Le niveau et ses maux, identifiants refaits ; `origin` = empreinte du fichier
 * @throws {PackageError}
 */
export async function readPackage(text) {
  const NOT_A_LEVEL = "Ce fichier n'est pas un niveau de Face Tower Defence.";
  if (typeof text !== 'string' || text.length > PACKAGE_LIMITS.fileBytes) {
    throw new PackageError('Ce fichier est trop gros pour être un niveau.');
  }
  let pkg;
  try { pkg = JSON.parse(text); } catch { throw new PackageError(NOT_A_LEVEL); }
  if (!isPlainObject(pkg) || pkg.ftd !== PACKAGE_KIND) throw new PackageError(NOT_A_LEVEL);
  if (pkg.version !== PACKAGE_VERSION || pkg.level?.version !== LEVEL_FORMAT_VERSION) {
    throw new PackageError(
      typeof pkg.version === 'number' && pkg.version > PACKAGE_VERSION
        ? "Ce niveau vient d'une version plus récente du jeu : mets le jeu à jour pour l'ouvrir."
        : NOT_A_LEVEL);
  }

  // --- Maux dessinés ---
  const list = pkg.maux ?? [];
  if (!Array.isArray(list) || list.length > PACKAGE_LIMITS.maux) throw new PackageError(`${NOT_A_LEVEL} (maux)`);
  const ids = new Set();
  for (const m of list) {
    const ok = isPlainObject(m)
      && typeof m.id === 'string' && m.id.length > 0 && m.id.length <= 64
      && !Object.hasOwn(DEFAULT_MAUX, m.id) && !ids.has(m.id)
      && typeof m.drawing === 'string' && m.drawing.length <= PACKAGE_LIMITS.drawingChars
      && DRAWING_RE.test(m.drawing);
    if (!ok) throw new PackageError('Un des dessins de ce niveau est abîmé : demande-lui de te le renvoyer.');
    ids.add(m.id);
  }
  const images = await Promise.all(list.map(m => checkImage(m.drawing)));
  if (images.includes(false)) throw new PackageError('Un des dessins de ce niveau ne se lit pas : demande-lui de te le renvoyer.');

  // --- Niveau : format E.5, et chaque mal cité est un mal du jeu ou un mal du fichier ---
  const isKnownMau = (ref) => typeof ref === 'string' && (Object.hasOwn(DEFAULT_MAUX, ref) || ids.has(ref));
  const errors = validateLevel(pkg.level, { isKnownMau });
  if (errors.length) {
    console.warn('[BMAD] Niveau reçu refusé :\n- ' + errors.join('\n- '));
    throw new PackageError(`${NOT_A_LEVEL} (${errors[0]})`);
  }

  // --- Identifiants refaits : à part du bestiaire, jamais de collision ---
  const level = cleanLevel(pkg.level);
  const origin = hashText(stableJson({ level, maux: list }));
  const id = newReceivedId();
  const idMap = new Map(list.map((m, i) => [m.id, `${id}~${i + 1}`]));
  level.id = id;
  for (const w of level.waves) for (const g of w.spawner) if (idMap.has(g.maux)) g.maux = idMap.get(g.maux);

  const now = Date.now();
  const maux = list.map((m) => {
    const options = normalizeOptions(isPlainObject(m.options) ? m.options : {});
    const mau = makeMau({
      id: idMap.get(m.id),
      archetype: deriveArchetype(options),   // recalculé : le fichier ne décide pas du comportement
      options,
      drawing: m.drawing,
      name: clampText(m.name, MAU_NAME_MAX),
      story: clampText(m.story, MAU_STORY_MAX),
    });
    mau.updated = now;
    return mau;
  });

  return { id, level, maux, origin };
}
