// ============================================================
// cutout.js — détourer le dessin d'une carte (F.2)
//
//   1. fond du papier estimé par blocs (pixels les plus clairs de chaque
//      bloc, blocs couverts d'encre remplacés par leurs voisins, puis
//      interpolation) : une feuille éclairée de travers redevient blanche
//   2. couleurs divisées par ce fond (balance des blancs comprise)
//   3. encre = assez sombre OU assez colorée (un jaune clair compte)
//   4. blanc relié au bord de la carte = fond, retiré ; les blancs
//      fermés (intérieur du corps) restent, en blanc pur
//   5. poussières retirées (petites taches loin du dessin), recadrage
//
// Le résultat garde son état (masques) pour la retouche de la revue :
// toucher un blanc fermé l'enlève (removeEnclosedWhite).
// ============================================================

/** Réglages du détourage (encre / papier). */
export const CUTOUT = {
  darkness: 0.2,      // encre si 1 - luminosité > ce seuil (après égalisation)
  chroma:   0.16,     // … ou si l'écart entre canaux dépasse ce seuil (couleurs claires)
  minPartMm: 1.6,     // une tache plus petite que ce carré (mm) est une poussière…
  minPartShare: 0.02, // … sauf si elle fait plus de 2 % du plus gros morceau
  minDrawingMm2: 30,  // en dessous : carte vide
  maxSide: 256,       // plus grand côté de l'image gardée (px)
};

/**
 * @typedef {object} Cutout
 * @property {boolean} empty
 * @property {number} w            Largeur de la carte (px)
 * @property {number} h
 * @property {number} ppm          px par mm
 * @property {Uint8ClampedArray} rgb   Couleurs égalisées (RGBA de la carte)
 * @property {Uint8Array} ink      1 = encre
 * @property {Uint8Array} solid    1 = pixel gardé (opaque)
 * @property {Uint8Array[]} history  États précédents de `solid` (Annuler)
 */

/**
 * Détoure une carte.
 * @param {ImageData} image  Intérieur de la carte, redressé
 * @param {number} ppm       px par mm
 * @returns {Cutout}
 */
export function cutout(image, ppm) {
  const { width: w, height: h, data } = image;
  const N = w * h;

  // --- 1. Fond du papier, par blocs ---
  const B = Math.max(8, Math.round(Math.min(w, h) / 10));
  const gw = Math.ceil(w / B), gh = Math.ceil(h / B);
  const bg = new Float32Array(gw * gh * 3);
  const bgL = new Float32Array(gw * gh);
  const hist = new Uint32Array(256);
  for (let by = 0; by < gh; by++) {
    for (let bx = 0; bx < gw; bx++) {
      hist.fill(0);
      let n = 0;
      const x1 = Math.min(w, (bx + 1) * B), y1 = Math.min(h, (by + 1) * B);
      for (let y = by * B; y < y1; y++) for (let x = bx * B; x < x1; x++) {
        const k = (y * w + x) * 4;
        hist[(data[k] * 77 + data[k + 1] * 150 + data[k + 2] * 29) >> 8]++; n++;
      }
      // 85e centile : seuil au-dessus duquel on est sur le papier
      let acc = 0, p75 = 255;
      for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.85) { p75 = v; break; } }
      let r = 0, g = 0, b = 0, m = 0;
      for (let y = by * B; y < y1; y++) for (let x = bx * B; x < x1; x++) {
        const k = (y * w + x) * 4;
        if (((data[k] * 77 + data[k + 1] * 150 + data[k + 2] * 29) >> 8) >= p75) { r += data[k]; g += data[k + 1]; b += data[k + 2]; m++; }
      }
      const i = by * gw + bx;
      bg[i * 3] = r / m; bg[i * 3 + 1] = g / m; bg[i * 3 + 2] = b / m;
      bgL[i] = (bg[i * 3] * 77 + bg[i * 3 + 1] * 150 + bg[i * 3 + 2] * 29) / 256;
    }
  }
  // Blocs couverts d'encre (bien plus sombres que le papier habituel) : remplacés par leurs voisins
  const sorted = [...bgL].sort((a, b) => a - b);
  const ref = sorted[Math.floor(sorted.length * 0.8)] || 255;
  const valid = new Uint8Array(gw * gh);
  for (let i = 0; i < valid.length; i++) valid[i] = bgL[i] >= ref * 0.88 ? 1 : 0;
  for (let pass = 0; pass < gw + gh; pass++) {
    let changed = false;
    for (let i = 0; i < valid.length; i++) {
      if (valid[i]) continue;
      const bx = i % gw, by = (i / gw) | 0;
      let r = 0, g = 0, b = 0, m = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = bx + dx, ny = by + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const j = ny * gw + nx;
        if (valid[j] === 1) { r += bg[j * 3]; g += bg[j * 3 + 1]; b += bg[j * 3 + 2]; m++; }
      }
      if (m) { bg[i * 3] = r / m; bg[i * 3 + 1] = g / m; bg[i * 3 + 2] = b / m; valid[i] = 2; changed = true; }
    }
    for (let i = 0; i < valid.length; i++) if (valid[i] === 2) valid[i] = 1;
    if (!changed) break;
  }
  if (!valid.some(v => v)) for (let i = 0; i < bg.length; i++) bg[i] = 235; // tout couvert : papier supposé

  // --- 2 & 3. Couleurs égalisées, encre ---
  const rgb = new Uint8ClampedArray(N * 4);
  const strength = new Float32Array(N);
  for (let y = 0; y < h; y++) {
    // Interpolation bilinéaire du fond entre les centres des blocs
    const gy = Math.min(gh - 1, Math.max(0, (y + 0.5) / B - 0.5));
    const y0 = gy | 0, y1 = Math.min(gh - 1, y0 + 1), fy = gy - y0;
    for (let x = 0; x < w; x++) {
      const gx = Math.min(gw - 1, Math.max(0, (x + 0.5) / B - 0.5));
      const x0 = gx | 0, x1 = Math.min(gw - 1, x0 + 1), fx = gx - x0;
      const k = (y * w + x) * 4;
      let mx = 0, mn = 1, L = 0;
      for (let ch = 0; ch < 3; ch++) {
        const a = bg[(y0 * gw + x0) * 3 + ch], b = bg[(y0 * gw + x1) * 3 + ch];
        const c = bg[(y1 * gw + x0) * 3 + ch], d = bg[(y1 * gw + x1) * 3 + ch];
        const p = (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
        const v = Math.min(1, data[k + ch] / Math.max(p, 1));
        rgb[k + ch] = v * 255;
        if (v > mx) mx = v;
        if (v < mn) mn = v;
        L += v * (ch === 0 ? 0.299 : ch === 1 ? 0.587 : 0.114);
      }
      rgb[k + 3] = 255;
      strength[y * w + x] = Math.max((1 - L) / CUTOUT.darkness, (mx - mn) / CUTOUT.chroma);
    }
  }
  let ink = new Uint8Array(N);
  for (let i = 0; i < N; i++) ink[i] = strength[i] >= 1 ? 1 : 0;
  // Nettoyage : grain isolé retiré, trous d'épingle bouchés
  ink = majority(ink, w, h);

  // --- 4. Fond = blanc relié au bord ; on franchit pas l'encre, épaissie d'1 px (petits trous du trait fermés) ---
  const wall = dilate(ink, w, h);
  const bgMask = floodFromBorder(wall, w, h);
  const solid = new Uint8Array(N);
  for (let i = 0; i < N; i++) solid[i] = bgMask[i] ? 0 : 1;
  // L'épaississement ne doit pas laisser de liseré blanc autour du trait
  for (let i = 0; i < N; i++) {
    if (!solid[i] || ink[i] || !wall[i]) continue;
    const x = i % w;
    if ((x > 0 && bgMask[i - 1]) || (x < w - 1 && bgMask[i + 1]) || (i >= w && bgMask[i - w]) || (i < N - w && bgMask[i + w])) solid[i] = 0;
  }

  // --- 5. Poussières ---
  removeSpecks(solid, w, h, ppm);

  const cut = { w, h, ppm, rgb, ink, solid, history: [], empty: false };
  cut.empty = area(solid) / (ppm * ppm) < CUTOUT.minDrawingMm2;
  return cut;
}

/** Nombre de pixels gardés. */
const area = (m) => { let n = 0; for (let i = 0; i < m.length; i++) n += m[i]; return n; };

/** Vote 3×3 : un pixel isolé disparaît, un trou d'épingle se bouche. */
function majority(m, w, h) {
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) n += m[yy * w + xx];
    }
    const i = y * w + x;
    out[i] = m[i] ? (n >= 3 ? 1 : 0) : (n >= 7 ? 1 : 0);
  }
  return out;
}

function dilate(m, w, h) {
  const out = new Uint8Array(m.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y * w + x]) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h) out[yy * w + xx] = 1;
    }
  }
  return out;
}

/** Pixels non-mur reliés au bord (4-connexité). */
function floodFromBorder(wall, w, h) {
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (i) => { if (!wall[i] && !seen[i]) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
  for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop(), x = i % w;
    if (x > 0) push(i - 1);
    if (x < w - 1) push(i + 1);
    if (i >= w) push(i - w);
    if (i < (h - 1) * w) push(i + w);
  }
  return seen;
}

/** Composantes de `solid` (4-connexité) : retire les poussières. */
function removeSpecks(solid, w, h, ppm) {
  const label = new Int32Array(w * h).fill(-1);
  const sizes = [];
  const stack = [];
  for (let s = 0; s < solid.length; s++) {
    if (!solid[s] || label[s] >= 0) continue;
    const id = sizes.length;
    let n = 0;
    label[s] = id; stack.push(s);
    while (stack.length) {
      const i = stack.pop(); n++;
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j >= 0 && j < solid.length && solid[j] && label[j] < 0) { label[j] = id; stack.push(j); }
      }
    }
    sizes.push(n);
  }
  if (!sizes.length) return;
  const largest = Math.max(...sizes);
  const min = Math.max((CUTOUT.minPartMm * ppm) ** 2, largest * CUTOUT.minPartShare);
  for (let i = 0; i < solid.length; i++) if (solid[i] && sizes[label[i]] < min) solid[i] = 0;
}

/** Boîte englobante des pixels gardés (+ marge). */
function bounds(cut, margin = 2) {
  const { w, h, solid } = cut;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (solid[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) return null;
  return {
    x0: Math.max(0, x0 - margin), y0: Math.max(0, y0 - margin),
    x1: Math.min(w - 1, x1 + margin), y1: Math.min(h - 1, y1 + margin),
  };
}

/**
 * Image détourée, recadrée, à pleine résolution de la carte.
 * Blancs fermés en blanc pur, encre un peu plus soutenue.
 * @returns {{ canvas: HTMLCanvasElement, box: object, mm: { w: number, h: number } } | null}
 */
export function renderCutout(cut) {
  const box = bounds(cut);
  if (!box) return null;
  const cw = box.x1 - box.x0 + 1, ch = box.y1 - box.y0 + 1;
  const c = document.createElement('canvas');
  c.width = cw; c.height = ch;
  const ctx = c.getContext('2d');
  const out = ctx.createImageData(cw, ch);
  const o = out.data;
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = (y + box.y0) * cut.w + (x + box.x0);
    const k = (y * cw + x) * 4, s = i * 4;
    if (!cut.solid[i]) { o[k + 3] = 0; continue; }
    if (cut.ink[i]) {
      // Encre : courbe qui assombrit les tons moyens (trait plus franc)
      for (let ch2 = 0; ch2 < 3; ch2++) o[k + ch2] = 255 * Math.pow(cut.rgb[s + ch2] / 255, 1.25);
    } else {
      o[k] = o[k + 1] = o[k + 2] = 255; // blanc fermé (intérieur du corps)
    }
    o[k + 3] = 255;
  }
  ctx.putImageData(out, 0, 0);
  return { canvas: c, box, mm: { w: +(cw / cut.ppm).toFixed(1), h: +(ch / cut.ppm).toFixed(1) } };
}

/** PNG (data URL) réduit à `maxSide`, pour le bestiaire. */
export function cutoutPng(cut, maxSide = CUTOUT.maxSide) {
  const r = renderCutout(cut);
  if (!r) return null;
  const k = Math.min(1, maxSide / Math.max(r.canvas.width, r.canvas.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(r.canvas.width * k));
  c.height = Math.max(1, Math.round(r.canvas.height * k));
  const ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(r.canvas, 0, 0, c.width, c.height);
  return { dataUrl: c.toDataURL('image/png'), mm: r.mm, width: c.width, height: c.height };
}

/**
 * Retouche : enlève le blanc fermé touché en (x, y), en px de la CARTE.
 * Si on touche un trait, on prend le blanc fermé le plus proche (rayon 1,5 mm).
 * @returns {boolean} true si quelque chose a été enlevé
 */
export function removeEnclosedWhite(cut, x, y) {
  const { w, h, ink, solid } = cut;
  const isHole = (i) => solid[i] && !ink[i];
  let seed = -1;
  const R = Math.round(1.5 * cut.ppm);
  for (let r = 0; r <= R && seed < 0; r++) {
    for (let dy = -r; dy <= r && seed < 0; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const xx = Math.round(x) + dx, yy = Math.round(y) + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      if (isHole(yy * w + xx)) { seed = yy * w + xx; break; }
    }
  }
  if (seed < 0) return false;
  cut.history.push(solid.slice());
  const stack = [seed];
  solid[seed] = 0;
  while (stack.length) {
    const i = stack.pop(), xx = i % w;
    for (const j of [xx > 0 ? i - 1 : -1, xx < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j >= 0 && j < solid.length && isHole(j)) { solid[j] = 0; stack.push(j); }
    }
  }
  return true;
}

/** Annule la dernière retouche. */
export function undoCutout(cut) {
  const prev = cut.history.pop();
  if (!prev) return false;
  cut.solid.set(prev);
  return true;
}
