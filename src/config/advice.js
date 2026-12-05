// ============================================================
// advice.js — conseil dynamique (H.3, phase 4)
//
// Des règles simples, lisibles, qui regardent la vague à venir et la
// défense en place, et proposent UNE perle, UNE plume ou UN talisman.
// Facultatif : le joueur peut l'ignorer, l'écarter ou couper les conseils.
//
// Pur : pas de rendu, pas de DOM. main.js affiche, GameManager agit.
// Les règles sont dans l'ordre de priorité : organe faible, volants,
// carapaces, nuée, fourmis. La première qui s'applique passe devant (le fil
// d'un talisman montre la première qui le vise).
// ============================================================

import { ARCHETYPES } from './archetypes.js';
import { resolveMau } from './maux.js';
import { TALISMANS, BEADS, FEATHERS, threadBlocker, itemPrice } from './talismans.js';

/** Seuils des règles (modifiables ici). */
export const ADVICE_RULES = {
  flyers: { min: 4, share: 0.35, lasting: 0.35 }, // ≥ 4 volants et ≥ 35 % de la vague ; Faucon si ≥ 35 % jusqu'à la fin du niveau
  heavy:  { min: 3, few: 2, share: 0.3 }, // ≥ 3 lourds, ou ≥ 2 et ≥ 30 % de la vague
  swarm:  { group: 8, delay: 0.6, total: 14 }, // un groupe de ≥ 8 à ≤ 0,6 s d'écart, ou ≥ 14 maux
  weak:   { hp: 0.5 },                    // organe vivant sous 50 % de ses PV
  ants:   { min: 8 },                     // ≥ 8 fourmis (rapides)
};

const ZONE_OF = { forehead: 'du front', cheek: 'de la joue', chin: 'du menton' };
/** « ton Épine de la joue », « ton Éventail du front » */
const yourTalisman = (t) => `ton ${t.rules.label} ${ZONE_OF[t.zone] ?? ''}`.trim();
const ORGAN_YOUR = { LEFT_EYE: 'Ton œil gauche', RIGHT_EYE: 'Ton œil droit', NOSE: 'Ton nez', MOUTH: 'Ta bouche' };
const PLACE_ARTICLE = { ATTACK: 'une Épine', SLOW: 'une Ancre', PUSH: 'un Éventail', PROTECT: 'une Égide' };

/**
 * Ce que contient une vague, lu par archétype (un mal du joueur compte
 * comme son archétype).
 */
export function readWave(wave) {
  const R = ADVICE_RULES;
  const out = { total: 0, flyers: 0, heavy: 0, ants: 0, swarm: 0, byArch: {} };
  for (const g of wave?.spawner ?? []) {
    const arch = ARCHETYPES[resolveMau(g.maux)?.archetype];
    if (!arch) continue;
    const c = g.count ?? 0;
    out.total += c;
    out.byArch[arch.id] = (out.byArch[arch.id] ?? 0) + c;
    if (arch.locomotion === 'air') out.flyers += c;
    if (arch.id === 'BEETLE' || arch.id === 'HORNET') out.heavy += c;
    if (arch.id === 'ANT') out.ants += c;
    if (c >= R.swarm.group && (g.delay ?? 1) <= R.swarm.delay) out.swarm = Math.max(out.swarm, c);
  }
  return out;
}

/** Plusieurs vagues lues ensemble (le reste du niveau). */
export function readWaves(waves) {
  const out = { total: 0, flyers: 0, heavy: 0, ants: 0 };
  for (const w of waves ?? []) {
    const r = readWave(w);
    out.total += r.total; out.flyers += r.flyers; out.heavy += r.heavy; out.ants += r.ants;
  }
  return out;
}

/** « 3 scarabées », « 2 frelons », « 5 maux lourds » */
function heavyLabel(w) {
  const b = w.byArch.BEETLE ?? 0, h = w.byArch.HORNET ?? 0;
  if (b && !h) return `${b} scarabée${b > 1 ? 's' : ''}`;
  if (h && !b) return `${h} frelon${h > 1 ? 's' : ''}`;
  return `${w.heavy} maux lourds`;
}

/**
 * @typedef {object} Advice
 * @property {string} key       identifiant stable (règle + objet + talisman)
 * @property {string} text      phrase du conseil (sans 💡)
 * @property {string} reason    raison en une ligne (badge du fil)
 * @property {object|null} target  talisman posé visé (ou null)
 * @property {{ kind: 'bead'|'feather', id: string }|null} item
 * @property {string|null} place   noyau à poser (s'il manque un talisman)
 * @property {number} price
 */

/**
 * Conseils applicables, du plus important au moins important.
 * @param {object} ctx
 * @param {object} ctx.wave        vague à venir (ou en cours)
 * @param {object[]} [ctx.rest]    cette vague et les suivantes (une plume est définitive)
 * @param {number} ctx.waveNumber
 * @param {object[]} ctx.talismans talismans posés ({ model, rules, zone })
 * @param {Object<string, {hp:number, maxHp:number}>} ctx.organs
 * @param {(organId: string) => object[]} ctx.coverers  Égides qui couvrent cet organe
 * @returns {Advice[]}
 */
export function advise({ wave, rest = null, waveNumber, talismans, organs = {}, coverers = () => [] }) {
  const R = ADVICE_RULES;
  const w = readWave(wave);
  const later = readWaves(rest ?? [wave]);
  const out = [];
  if (!w.total) return out;

  const of = (core) => talismans.filter(t => t.rules.id === core);
  const noFeather = (t) => !t.model.feather;
  const canBead = (id) => (t) => !threadBlocker(t.model, t.zone, { kind: 'bead', id });
  const has = (pred) => talismans.some(pred);

  const onTalisman = (rule, t, item, why) => {
    const def = item.kind === 'bead' ? BEADS[item.id] : FEATHERS[item.id];
    out.push({
      key: `${rule}:${item.id}:${talismans.indexOf(t)}`,
      text: `${why} : une ${def.fullLabel.toLowerCase()} sur ${yourTalisman(t)} ?`,
      reason: `${why} (vague ${waveNumber})`,
      target: t, item, place: null, price: itemPrice(t.model, item),
    });
  };
  const toPlace = (rule, core, text) => {
    out.push({ key: `${rule}:place:${core}`, text, reason: text, target: null, item: null, place: core, price: TALISMANS[core].cost });
  };

  // 1. Un organe faible (le plus urgent) → une Égide, sinon le Cygne sur celle qui le couvre
  for (const [id, o] of Object.entries(organs)) {
    if (!(o.hp > 0) || o.hp / o.maxHp >= R.weak.hp) continue;
    const why = `${ORGAN_YOUR[id] ?? 'Un organe'} est à ${Math.round(100 * o.hp / o.maxHp)} %`;
    const egides = coverers(id);
    if (!egides.length) toPlace(`weak-${id}`, 'PROTECT', `${why} : pose ${PLACE_ARTICLE.PROTECT} à côté ?`);
    else if (!egides.some(t => t.model.feather === 'SWAN')) {
      const free = egides.find(noFeather);
      if (free) onTalisman(`weak-${id}`, free, { kind: 'feather', id: 'SWAN' }, why);
    }
    break; // un seul organe à la fois
  }

  // 2. Beaucoup de volants → Faucon s'ils restent nombreux jusqu'à la fin du
  //    niveau (une Épine au Faucon ignore ce qui rampe), sinon Azur ; sinon une Épine
  if (w.flyers >= R.flyers.min && w.flyers / w.total >= R.flyers.share
      && !has(t => t.model.feather === 'FALCON' || t.model.beads.includes('SKY'))) {
    const why = `${w.flyers} volants arrivent`;
    const lasting = later.total > 0 && later.flyers / later.total >= R.flyers.lasting;
    const thorns = of('ATTACK');
    const free = thorns.find(noFeather), sky = thorns.find(canBead('SKY'));
    if (lasting && free) onTalisman('flyers', free, { kind: 'feather', id: 'FALCON' }, `${why}, et d’autres après`);
    else if (sky) onTalisman('flyers', sky, { kind: 'bead', id: 'SKY' }, why);
    else if (free) onTalisman('flyers', free, { kind: 'feather', id: 'FALCON' }, why);
    else if (!thorns.length) toPlace('flyers', 'ATTACK', `${why} : pose ${PLACE_ARTICLE.ATTACK}, elle tire aussi sur ce qui vole ?`);
  }

  // 3. Des carapaces → Pic, sinon Aigle, sinon Grenat
  if ((w.heavy >= R.heavy.min || (w.heavy >= R.heavy.few && w.heavy / w.total >= R.heavy.share))
      && !has(t => t.model.feather === 'WOODPECKER' || t.model.feather === 'EAGLE')) {
    const why = `${heavyLabel(w)} arrive${w.heavy > 1 ? 'nt' : ''}`;
    const thorn = of('ATTACK').find(noFeather), fan = of('PUSH').find(noFeather);
    const force = of('ATTACK').find(canBead('FORCE'));
    if (thorn) onTalisman('heavy', thorn, { kind: 'feather', id: 'WOODPECKER' }, why);
    else if (fan) onTalisman('heavy', fan, { kind: 'feather', id: 'EAGLE' }, why);
    else if (force) onTalisman('heavy', force, { kind: 'bead', id: 'FORCE' }, why);
  }

  // 4. Une nuée → Hirondelle, sinon Héron, sinon une Ancre
  if ((w.swarm >= R.swarm.group || w.total >= R.swarm.total)
      && !has(t => t.model.feather === 'SWALLOW' || t.model.feather === 'HERON')) {
    const why = `Une nuée de ${w.swarm || w.total} maux`;
    const fan = of('PUSH').find(noFeather), anchor = of('SLOW').find(noFeather);
    if (fan) onTalisman('swarm', fan, { kind: 'feather', id: 'SWALLOW' }, why);
    else if (anchor) onTalisman('swarm', anchor, { kind: 'feather', id: 'HERON' }, why);
    else if (!of('SLOW').length) toPlace('swarm', 'SLOW', `${why} : pose ${PLACE_ARTICLE.SLOW}, elle les ralentit tous à la fois ?`);
  }

  // 5. Des fourmis en nombre → Chouette sur une Ancre
  if (w.ants >= R.ants.min && !has(t => t.model.feather === 'OWL')) {
    const anchor = of('SLOW').find(noFeather);
    if (anchor) onTalisman('ants', anchor, { kind: 'feather', id: 'OWL' }, `${w.ants} fourmis, rapides`);
  }

  return out;
}
