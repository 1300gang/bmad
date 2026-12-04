// ============================================================
// scan.js — lire une photo de feuille de maux (F.2)
//
//   1. photo réduite (2400 px max) dans un canvas
//   2. QR codes : cherchés dans chaque quart de la photo, puis dans la
//      photo entière en masquant ceux déjà trouvés (jsQR ne rend qu'un
//      code par appel). Leur contenu dit quel coin ils sont : l'orientation
//      de la photo n'a pas d'importance
//   3. homographie feuille (mm) → photo (px), moindres carrés sur les
//      4 coins de chaque QR code (12 à 16 points)
//   4. chaque carte est échantillonnée (bilinéaire) à `ppm` px/mm,
//      en retrait du cadre imprimé
//
// Tout se passe dans le navigateur : la photo ne quitte pas l'appareil.
// ============================================================

import { loadLib } from '../utils/loadScript.js';
import { LAYOUTS, parseQr, qrCorners, allCards } from './layout.js';

/** Plus grand côté de la photo traitée (px). */
export const MAX_SIDE = 2400;
/** Résolution des cartes découpées (px par mm). */
export const CARD_PPM = 6;

export class ScanError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** Fichier image (photo) → canvas réduit, orientation EXIF appliquée. */
export async function fileToCanvas(file, maxSide = MAX_SIDE) {
  let src;
  try {
    src = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    src = await new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload  = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new ScanError('image', "Cette image ne s'ouvre pas.")); };
      img.src = url;
    });
  }
  return sourceToCanvas(src, maxSide);
}

/** Image quelconque → canvas réduit à `maxSide`. */
export function sourceToCanvas(src, maxSide = MAX_SIDE) {
  const w0 = src.naturalWidth || src.width, h0 = src.naturalHeight || src.height;
  const k = Math.min(1, maxSide / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k));
  c.height = Math.max(1, Math.round(h0 * k));
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, 0, 0, c.width, c.height);
  src.close?.();
  return c;
}

// ------------------------------------------------------------
// QR codes
// ------------------------------------------------------------

/**
 * Cherche les QR codes d'une feuille de maux.
 * @returns {Promise<{ layout: string, corner: string, points: number[][] }[]>}
 *          points = coins du symbole (haut-gauche, haut-droite, bas-droite, bas-gauche du code), px de `canvas`
 */
export async function findSheetCodes(canvas) {
  const jsQR = await loadLib('jsQR');
  const found = new Map(); // coin → code
  const W = canvas.width, H = canvas.height;

  const tryRegion = (sx, sy, sw, sh, scale = 1) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(sw * scale));
    c.height = Math.max(1, Math.round(sh * scale));
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const res = jsQR(img.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
    return res ? accept(res, sx, sy, scale) : null;
  };

  const accept = (res, ox, oy, scale) => {
    const info = parseQr(res.data);
    if (!info) return null;
    const L = res.location;
    const points = [L.topLeftCorner, L.topRightCorner, L.bottomRightCorner, L.bottomLeftCorner]
      .map(p => [ox + p.x / scale, oy + p.y / scale]);
    if (!found.has(info.corner)) found.set(info.corner, { ...info, points });
    return info;
  };

  // 1) Quarts de la photo (60 % de chaque côté : recouvrement au milieu)
  const fw = Math.round(W * 0.6), fh = Math.round(H * 0.6);
  const quads = [[0, 0], [W - fw, 0], [0, H - fh], [W - fw, H - fh]];
  for (const [sx, sy] of quads) {
    if (!tryRegion(sx, sy, fw, fh)) tryRegion(sx, sy, fw, fh, 0.5); // flou : parfois mieux à demi-résolution
  }

  // 2) Photo entière, en masquant les codes déjà trouvés (feuille très petite ou de biais)
  if (found.size < 4) {
    const scale = Math.min(1, 1400 / Math.max(W, H));
    const c = document.createElement('canvas');
    c.width = Math.round(W * scale); c.height = Math.round(H * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, c.width, c.height);
    for (let guard = 0; guard < 4 && found.size < 4; guard++) {
      ctx.fillStyle = '#fff';
      for (const code of found.values()) {
        ctx.beginPath();
        code.points.forEach(([x, y], i) => (i ? ctx.lineTo : ctx.moveTo).call(ctx, x * scale, y * scale));
        ctx.closePath();
        ctx.lineWidth = 6;
        ctx.strokeStyle = '#fff';
        ctx.fill(); ctx.stroke();
      }
      const img = ctx.getImageData(0, 0, c.width, c.height);
      const res = jsQR(img.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
      if (!res) break;
      const info = parseQr(res.data);
      if (!info || found.has(info.corner)) break;
      accept(res, 0, 0, scale);
    }
  }
  return [...found.values()];
}

// ------------------------------------------------------------
// Homographie
// ------------------------------------------------------------

/** Normalisation de Hartley : centre et échelle (distance moyenne √2). */
function normalizer(pts) {
  let mx = 0, my = 0;
  for (const [x, y] of pts) { mx += x; my += y; }
  mx /= pts.length; my /= pts.length;
  let d = 0;
  for (const [x, y] of pts) d += Math.hypot(x - mx, y - my);
  const s = Math.SQRT2 / ((d / pts.length) || 1);
  return { T: [s, 0, -s * mx, 0, s, -s * my, 0, 0, 1], apply: ([x, y]) => [s * (x - mx), s * (y - my)] };
}

const mul3 = (A, B) => {
  const C = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) C[r * 3 + c] += A[r * 3 + k] * B[k * 3 + c];
  return C;
};

function inv3(m) {
  const [a, b, c, d, e, f, g, h, i] = m;
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C;
  if (Math.abs(det) < 1e-12) return null;
  return [A, -(b * i - c * h), b * f - c * e, B, a * i - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map(v => v / det);
}

/** Résout A x = b (Gauss, pivot partiel). A : n×n en tableau de lignes. */
function solve(A, b) {
  const n = b.length;
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    if (Math.abs(A[piv][col]) < 1e-12) return null;
    [A[col], A[piv]] = [A[piv], A[col]]; [b[col], b[piv]] = [b[piv], b[col]];
    for (let r = col + 1; r < n; r++) {
      const f = A[r][col] / A[col][col];
      for (let c = col; c < n; c++) A[r][c] -= f * A[col][c];
      b[r] -= f * b[col];
    }
  }
  const x = new Array(n);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let c = r + 1; c < n; c++) s -= A[r][c] * x[c];
    x[r] = s / A[r][r];
  }
  return x;
}

/**
 * Homographie (3×3, tableau de 9) qui envoie `src` sur `dst`, moindres carrés (≥ 4 points).
 * @returns {number[]|null}
 */
export function homography(src, dst) {
  if (src.length < 4) return null;
  const ns = normalizer(src), nd = normalizer(dst);
  const AtA = Array.from({ length: 8 }, () => new Array(8).fill(0));
  const Atb = new Array(8).fill(0);
  for (let i = 0; i < src.length; i++) {
    const [x, y] = ns.apply(src[i]);
    const [u, v] = nd.apply(dst[i]);
    const rows = [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]];
    for (const r of rows) {
      for (let a = 0; a < 8; a++) {
        Atb[a] += r[a] * r[8];
        for (let b = 0; b < 8; b++) AtA[a][b] += r[a] * r[b];
      }
    }
  }
  const h = solve(AtA, Atb);
  if (!h) return null;
  const Hn = [...h, 1];
  const TdInv = inv3(nd.T);
  if (!TdInv) return null;
  const H = mul3(mul3(TdInv, Hn), ns.T);
  return H.map(v => v / H[8]);
}

/** Applique une homographie à un point. */
export function applyH(H, x, y) {
  const w = H[6] * x + H[7] * y + H[8];
  return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w];
}

// ------------------------------------------------------------
// Feuille → cartes
// ------------------------------------------------------------

/**
 * Lit une feuille photographiée.
 * @param {HTMLCanvasElement} canvas  Photo réduite (fileToCanvas)
 * @returns {Promise<{ layout: object, codes: object[], error: number, cards: { card: object, image: ImageData, ppm: number }[] }>}
 */
export async function readSheet(canvas, { ppm = CARD_PPM } = {}) {
  const codes = await findSheetCodes(canvas);
  if (codes.length === 0) {
    throw new ScanError('no-code', "Je ne vois aucun des 4 carrés des coins. Photographie la feuille entière, à plat, bien éclairée.");
  }
  // Mise en page la plus représentée (une seule feuille par photo)
  const byLayout = {};
  for (const c of codes) (byLayout[c.layout] ??= []).push(c);
  const [layoutId, mine] = Object.entries(byLayout).sort((a, b) => b[1].length - a[1].length)[0];
  const layout = LAYOUTS[layoutId];
  if (!layout) throw new ScanError('layout', `Feuille « ${layoutId} » inconnue : mets le jeu à jour.`);
  if (mine.length < 3) {
    throw new ScanError('few-codes', `Je ne vois que ${mine.length} des 4 carrés des coins. Recule un peu pour que la feuille entière soit sur la photo.`);
  }

  const src = [], dst = [];
  for (const c of mine) {
    qrCorners(layout, c.corner).forEach((p, i) => { src.push(p); dst.push(c.points[i]); });
  }
  const H = homography(src, dst);
  if (!H) throw new ScanError('geometry', 'Feuille illisible : essaie une autre photo, plus de face.');

  // Qualité : écart moyen entre les coins mesurés et recalculés (px)
  let err = 0;
  src.forEach(([x, y], i) => { const [u, v] = applyH(H, x, y); err += Math.hypot(u - dst[i][0], v - dst[i][1]); });
  err /= src.length;
  const scale = Math.hypot(...applyH(H, 0, 0).map((v, i) => v - applyH(H, layout.width, 0)[i])) / layout.width; // px/mm
  if (err > Math.max(6, scale * 2.5)) {
    throw new ScanError('geometry', 'La feuille semble pliée ou la photo floue. Pose-la bien à plat et recommence.');
  }

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const photo = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const cards = allCards(layout).map(card => ({ card, image: sampleCard(photo, H, card, layout.cardInset, ppm), ppm }));
  return { layout, codes: mine, error: err, pxPerMm: scale, cards };
}

/** Intérieur d'une carte, redressé, à `ppm` px/mm (bilinéaire). */
export function sampleCard(photo, H, card, inset, ppm) {
  const wmm = card.w - 2 * inset, hmm = card.h - 2 * inset;
  const w = Math.max(1, Math.round(wmm * ppm)), h = Math.max(1, Math.round(hmm * ppm));
  const out = new ImageData(w, h);
  const o = out.data, s = photo.data, SW = photo.width, SH = photo.height;
  for (let j = 0; j < h; j++) {
    const my = card.y + inset + (j + 0.5) / ppm;
    for (let i = 0; i < w; i++) {
      const mx = card.x + inset + (i + 0.5) / ppm;
      let [u, v] = applyH(H, mx, my);
      u -= 0.5; v -= 0.5;
      const k = (j * w + i) * 4;
      if (u < 0 || v < 0 || u >= SW - 1 || v >= SH - 1) {
        o[k] = o[k + 1] = o[k + 2] = 255; o[k + 3] = 255; // hors photo : papier
        continue;
      }
      const x0 = u | 0, y0 = v | 0, fx = u - x0, fy = v - y0;
      const a = (y0 * SW + x0) * 4, b = a + 4, c = a + SW * 4, d = c + 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = s[a + ch] + (s[b + ch] - s[a + ch]) * fx;
        const bot = s[c + ch] + (s[d + ch] - s[c + ch]) * fx;
        o[k + ch] = top + (bot - top) * fy;
      }
      o[k + 3] = 255;
    }
  }
  return out;
}
