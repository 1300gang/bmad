// ============================================================
// sheetSvg.js — la feuille de maux en SVG, à l'échelle (F.1)
//
// Unités du SVG = millimètres (viewBox = taille de la feuille) :
// imprimée en A4 sans marge, chaque carte a sa vraie taille.
// Les QR codes sont dessinés module par module (rectangles noirs),
// avec qrcode-generator chargé à la demande.
// ============================================================

import { loadLib } from '../utils/loadScript.js';
import { qrText } from './layout.js';

const esc = (s) => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Modules d'un QR code (true = noir). Correction M, mode alphanumérique. */
export async function qrModules(text) {
  const qrcode = await loadLib('qrcode');
  const qr = qrcode(0, 'M');
  qr.addData(text, 'Alphanumeric');
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/** Un QR code en SVG : symbole de `size` mm à (x, y), sans zone blanche (la marge du papier en sert). */
function qrSvg(modules, x, y, size) {
  const n = modules.length;
  const m = size / n;
  let d = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (modules[r][c]) d += `M${(x + c * m).toFixed(3)} ${(y + r * m).toFixed(3)}h${m.toFixed(3)}v${m.toFixed(3)}h${(-m).toFixed(3)}z`;
    }
  }
  // Zone blanche explicite (4 modules) : ne compte pas sur le fond
  const q = 4 * m;
  return `<rect x="${x - q}" y="${y - q}" width="${size + 2 * q}" height="${size + 2 * q}" fill="#fff"/>` +
         `<path d="${d}" fill="#000" shape-rendering="crispEdges"/>`;
}

/**
 * Feuille complète en SVG (chaîne).
 * @param {import('./layout.js').SheetLayout} layout
 */
export async function sheetSvg(layout) {
  const { width: W, height: H } = layout;
  const parts = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}mm" height="${H}mm" font-family="Helvetica, Arial, sans-serif">`);
  parts.push(`<rect width="${W}" height="${H}" fill="#fff"/>`);

  // QR codes aux 4 coins
  for (const corner of ['TL', 'TR', 'BL', 'BR']) {
    const { x, y } = layout.qr[corner];
    parts.push(qrSvg(await qrModules(qrText(layout.id, corner)), x, y, layout.qrSize));
  }

  // En-tête, entre les deux QR codes du haut
  const midX = W / 2;
  parts.push(`<text x="${midX}" y="15" text-anchor="middle" font-size="6.2" font-weight="700" letter-spacing="0.4">FACE TOWER DEFENCE</text>`);
  parts.push(`<text x="${midX}" y="21" text-anchor="middle" font-size="3.3">Dessine le <tspan font-weight="700">corps</tspan> de ton mal, <tspan font-weight="700">la tête en haut ↑</tspan>. Un mal par carte.</text>`);
  parts.push(`<text x="${midX}" y="25.5" text-anchor="middle" font-size="3.3">Ne touche pas le cadre. Colorie bien (feutres, crayons appuyés).</text>`);
  parts.push(`<text x="${midX}" y="30" text-anchor="middle" font-size="3.3">Le jeu ajoute les pattes, les roues ou les ailes.</text>`);

  // Groupes et cartes
  for (const g of layout.groups) {
    const x0 = g.cards[0].x;
    parts.push(`<text x="${x0}" y="${g.labelY}" font-size="4.2" font-weight="700" letter-spacing="0.3">${esc(g.label)}<tspan font-size="3.2" font-weight="400" letter-spacing="0"> · ${esc(g.hint)}</tspan></text>`);
    const xr = g.cards[g.cards.length - 1].x + g.cards[g.cards.length - 1].w;
    parts.push(`<text x="${xr}" y="${g.labelY}" text-anchor="end" font-size="3.2">tête ↑</text>`);
    for (const c of g.cards) {
      parts.push(`<rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="${layout.cardRadius}" fill="#fff" stroke="#000" stroke-width="0.45"/>`);
    }
  }

  // Pied de page, entre les deux QR codes du bas
  const fy = layout.qr.BL.y + layout.qrSize / 2;
  parts.push(`<text x="${midX}" y="${fy - 1.5}" text-anchor="middle" font-size="3">Scanne la feuille dans le jeu : Créer › Scanner une feuille</text>`);
  parts.push(`<text x="${midX}" y="${fy + 3}" text-anchor="middle" font-size="2.6" fill="#555">Feuille de maux · mise en page ${esc(layout.id)} · ne pas couvrir les 4 carrés des coins</text>`);

  parts.push('</svg>');
  return parts.join('');
}
