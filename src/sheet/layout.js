// ============================================================
// layout.js — mises en page des feuilles de maux (F.1)
//
// Décrite UNE fois, en millimètres (origine en haut à gauche),
// elle sert à DESSINER la feuille (sheetSvg.js, feuille.html) et à la
// LIRE au scan (scan.js) : coins des QR codes, puis position des cartes.
//
// Contenu d'un QR code : `FTD1:<mise en page>:<coin>`, ex. « FTD1:A:TL ».
// Plus tard (mille-pattes) : une mise en page `B`, mêmes QR codes.
// ============================================================

/** Préfixe des QR codes d'une feuille de maux (version 1 du format). */
export const QR_PREFIX = 'FTD1';

/** Lit le contenu d'un QR code. @returns {{ layout: string, corner: string } | null} */
export function parseQr(text) {
  const m = /^FTD1:([A-Z0-9]{1,4}):(TL|TR|BL|BR)$/.exec(String(text ?? '').trim());
  return m ? { layout: m[1], corner: m[2] } : null;
}

export const qrText = (layoutId, corner) => `${QR_PREFIX}:${layoutId}:${corner}`;

/**
 * @typedef {object} Card
 * @property {string} id         ex. 'ANT-1'
 * @property {string} archetype  Archétype de départ (groupe)
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 *
 * @typedef {object} Group
 * @property {string} archetype
 * @property {string} label
 * @property {string} hint
 * @property {number} labelY      Ligne de base du nom du groupe
 * @property {Card[]} cards
 *
 * @typedef {object} SheetLayout
 * @property {string} id
 * @property {number} width   mm
 * @property {number} height  mm
 * @property {number} qrSize  Côté du symbole QR (sans la zone blanche), mm
 * @property {Record<'TL'|'TR'|'BL'|'BR', { x: number, y: number }>} qr  Coin haut-gauche de chaque symbole
 * @property {number} cardRadius
 * @property {number} cardInset  Retrait de l'échantillonnage à l'intérieur du cadre (mm)
 * @property {Group[]} groups
 */

/** Rangée de cartes identiques, collées aux marges, séparées par `gap`. */
function row(archetype, count, y, h, { left = 10, right = 200, gap = 8 } = {}) {
  const w = (right - left - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({
    id: `${archetype}-${i + 1}`, archetype,
    x: left + i * (w + gap), y, w, h,
  }));
}

/** Mise en page A : A4 portrait, 3 fourmis, 2 scarabées, 3 mouches. */
export const LAYOUT_A = {
  id: 'A',
  width: 210,
  height: 297,
  qrSize: 20,
  qr: {
    TL: { x: 8,   y: 8   },
    TR: { x: 182, y: 8   },
    BL: { x: 8,   y: 269 },
    BR: { x: 182, y: 269 },
  },
  cardRadius: 3,
  cardInset: 2.5,
  groups: [
    { archetype: 'ANT',    label: 'FOURMIS',   hint: 'petites et rapides',        labelY: 41,  cards: row('ANT',    3, 44,  55) },
    { archetype: 'BEETLE', label: 'SCARABÉES', hint: 'gros et résistants',        labelY: 108, cards: row('BEETLE', 2, 111, 72) },
    { archetype: 'FLY',    label: 'MOUCHES',   hint: 'volent autour de la tête',  labelY: 192, cards: row('FLY',    3, 195, 55) },
  ],
};

export const LAYOUTS = { A: LAYOUT_A };

/** Toutes les cartes d'une mise en page. */
export const allCards = (layout) => layout.groups.flatMap(g => g.cards);

/**
 * Les 4 coins (mm) du symbole QR d'un coin de feuille, dans l'ordre
 * haut-gauche, haut-droite, bas-droite, bas-gauche DU SYMBOLE
 * (même ordre que la position renvoyée par jsQR).
 */
export function qrCorners(layout, corner) {
  const { x, y } = layout.qr[corner];
  const s = layout.qrSize;
  return [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
}
