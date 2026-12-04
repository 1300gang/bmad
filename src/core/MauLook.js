// ============================================================
// MauLook — dessin du joueur + appendice animé (F.4)
//
// Le joueur dessine le CORPS (tête en haut). Le jeu ajoute autour,
// et anime, l'appendice choisi dans la fiche : roues, chenilles,
// ailes de mouche ou hélice. Purement cosmétique (décision 8).
//
// Pattes : animation PROCÉDURALE (src/entities/LegRig.js), 4 tubes
// coudés aux pieds posés sur la peau. Ici on ne fait que lire, dans le
// dessin, où les accrocher (bords du corps) et de quelle encre les faire.
//
// Les images de l'animation sont composées UNE fois par mal et par
// réglage, dans des canvas 2D (un par image), puis converties en
// textures Three.js partagées par tous les maux du même dessin.
//   - la fiche (F.3) joue les canvas
//   - Enemy.js change de texture selon son temps d'animation
//
// Repère d'une image : le corps est mis à l'échelle BODY_PX (plus grand
// côté), les appendices dépassent autour ; l'image est recadrée au plus
// près de tout ce qui est dessiné dans l'animation.
// ============================================================

import * as THREE from 'three';
import { normalizeOptions, isDefaultMau } from '../config/maux.js';

/** Plus grand côté du corps dans une image (px). */
const BODY_PX = 128;
/** Marge du canvas de travail autour du corps (× taille du corps). */
const ROOM = 1.1;
/** Encre des appendices : celle des dessins par défaut. */
const INK = '#1b1b1b';

/** Images et vitesse (images par seconde d'animation) de chaque appendice. */
const ANIM = {
  legs:   { frames: 1, fps: 0 },  // pattes procédurales (LegRig), pas d'images
  wheels: { frames: 6, fps: 14 },
  treads: { frames: 6, fps: 14 },
  wings:  { frames: 4, fps: 28 },
  rotor:  { frames: 6, fps: 30 },
  crawl:  { frames: 1, fps: 0 },
  hover:  { frames: 1, fps: 0 },
};

/**
 * @typedef {object} MauLookData
 * @property {HTMLCanvasElement[]} canvases  Une image par canvas
 * @property {THREE.Texture[]} textures       Même ordre que canvases
 * @property {number} fps                     Images par seconde d'animation (0 = fixe)
 * @property {number} aspect                  largeur / hauteur d'une image
 * @property {number} bodyScale               plus grand côté de l'image / plus grand côté du corps
 * @property {{ x: number, y: number }} center  Centre du corps dans l'image (0–1, y vers le haut, comme Sprite.center)
 * @property {{ length: string, color: string, hips: {x:number,z:number}[] }|null} legs
 *           Pattes procédurales : accroches (× plus grand côté du corps, x vers la droite,
 *           z vers la tête, depuis le centre du corps) et couleur de l'encre du dessin
 * @property {boolean} ok
 */

/** clé (id|updated) → MauLookData */
const cache = new Map();
/** id → clé courante (pour libérer l'ancienne version d'un mal modifié) */
const currentKey = new Map();
/** clé → Promise */
const pending = new Map();

const keyOf = (mau) => `${mau.id}|${mau.updated ?? 0}`;

/** Le mal a-t-il besoin d'une composition (dessin du joueur) ? */
export function hasCustomLook(mau) {
  return !!mau && !isDefaultMau(mau) && typeof mau.drawing === 'string';
}

/** Composition prête (ou null : pas encore préparée, ou mau par défaut). */
export function getMauLook(mau) {
  return hasCustomLook(mau) ? cache.get(keyOf(mau)) ?? null : null;
}

/**
 * Prépare la composition d'un mal (une fois par version du mal).
 * @returns {Promise<MauLookData|null>}
 */
export function prepareMauLook(mau) {
  if (!hasCustomLook(mau)) return Promise.resolve(null);
  const key = keyOf(mau);
  if (cache.has(key)) return Promise.resolve(cache.get(key));
  if (pending.has(key)) return pending.get(key);

  const p = loadImage(mau.drawing)
    .then((img) => {
      const look = composeLook(img, normalizeOptions(mau.options));
      // Ancienne version de ce mal (fiche modifiée) : textures libérées
      const old = currentKey.get(mau.id);
      if (old && old !== key) { disposeLook(cache.get(old)); cache.delete(old); }
      currentKey.set(mau.id, key);
      cache.set(key, look);
      return look;
    })
    .catch((err) => { console.warn('[BMAD] Dessin du mal illisible :', mau.id, err); return null; })
    .finally(() => pending.delete(key));
  pending.set(key, p);
  return p;
}

/** Prépare plusieurs maux ; un échec ne bloque pas les autres. */
export async function prepareMauLooks(list) {
  await Promise.all([...new Set(list)].map(prepareMauLook));
}

/** Oublie la composition d'un mal supprimé. */
export function forgetMauLook(id) {
  const key = currentKey.get(id);
  if (key) { disposeLook(cache.get(key)); cache.delete(key); currentKey.delete(id); }
}

function disposeLook(look) {
  for (const t of look?.textures ?? []) t.dispose();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => reject(new Error('image illisible'));
    img.src = src;
  });
}

// ------------------------------------------------------------
// Composition
// ------------------------------------------------------------

/**
 * Compose les images de l'animation : corps + appendice.
 * Exportée pour la fiche et les tests.
 * @param {CanvasImageSource & { width: number, height: number }} img  Le corps (fond transparent)
 * @param {import('../config/maux.js').MauOptions} options
 * @returns {MauLookData}
 */
export function composeLook(img, options) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  const k  = BODY_PX / Math.max(iw, ih, 1);
  const W  = Math.max(1, Math.round(iw * k)), H = Math.max(1, Math.round(ih * k));

  // Corps à l'échelle + silhouette (premier et dernier pixel opaque de chaque ligne)
  const body = document.createElement('canvas');
  body.width = W; body.height = H;
  const bctx = body.getContext('2d');
  bctx.drawImage(img, 0, 0, W, H);
  const alpha = bctx.getImageData(0, 0, W, H).data;
  const rows = new Array(H);
  let top = H, bottom = -1;
  for (let y = 0; y < H; y++) {
    let x0 = -1, x1 = -1;
    for (let x = 0; x < W; x++) {
      if (alpha[(y * W + x) * 4 + 3] > 110) { if (x0 < 0) x0 = x; x1 = x; }
    }
    rows[y] = x0 < 0 ? null : [x0, x1];
    if (x0 >= 0) { top = Math.min(top, y); bottom = y; }
  }
  if (bottom < 0) { top = 0; bottom = H - 1; } // dessin vide : on fait avec le rectangle

  const anim = ANIM[options.move] ?? ANIM.crawl;
  const base = (W + H) / 2;
  const room = Math.ceil(base * ROOM);
  const CW = W + 2 * room, CH = H + 2 * room;
  const ox = room, oy = room;

  const geo = { W, H, ox, oy, base, rows, top, bottom, lw: Math.max(2, base * 0.045) };

  // Toutes les images dans un canvas de travail, puis recadrage commun
  const raw = [];
  for (let f = 0; f < anim.frames; f++) {
    const c = document.createElement('canvas');
    c.width = CW; c.height = CH;
    const ctx = c.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const phase = anim.frames > 1 ? f / anim.frames : 0;
    drawAppendage(ctx, geo, options, phase, 'under');
    ctx.drawImage(body, ox, oy);
    drawAppendage(ctx, geo, options, phase, 'over');
    raw.push(c);
  }

  // Boîte englobante de tout ce qui est dessiné dans l'animation
  let bx0 = CW, by0 = CH, bx1 = -1, by1 = -1;
  for (const c of raw) {
    const d = c.getContext('2d').getImageData(0, 0, CW, CH).data;
    for (let y = 0; y < CH; y++) {
      for (let x = 0; x < CW; x++) {
        if (d[(y * CW + x) * 4 + 3] > 8) {
          if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
          if (y < by0) by0 = y; if (y > by1) by1 = y;
        }
      }
    }
  }
  if (bx1 < 0) { bx0 = ox; by0 = oy; bx1 = ox + W - 1; by1 = oy + H - 1; }
  const pad = 2;
  bx0 = Math.max(0, bx0 - pad); by0 = Math.max(0, by0 - pad);
  bx1 = Math.min(CW - 1, bx1 + pad); by1 = Math.min(CH - 1, by1 + pad);
  const fw = bx1 - bx0 + 1, fh = by1 - by0 + 1;

  const canvases = raw.map((c) => {
    const out = document.createElement('canvas');
    out.width = fw; out.height = fh;
    out.getContext('2d').drawImage(c, bx0, by0, fw, fh, 0, 0, fw, fh);
    return out;
  });

  const textures = canvases.map((c) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });

  // Centre du CORPS dans l'image (Sprite.center : x vers la droite, y vers le HAUT)
  const cx = ox + W / 2 - bx0, cy = oy + H / 2 - by0;
  return {
    canvases, textures,
    fps: anim.frames > 1 ? anim.fps : 0,
    aspect: fw / fh,
    bodyScale: Math.max(fw, fh) / Math.max(W, H),
    center: { x: cx / fw, y: 1 - cy / fh },
    legs: options.move === 'legs' ? legRig(geo, alpha, options) : null,
    ok: true,
  };
}

/**
 * Pattes procédurales : accroches au bord du corps (devant et derrière)
 * et couleur de l'encre (pixels les plus sombres du dessin).
 */
function legRig(geo, rgb, options) {
  const { W, H, lw } = geo;
  const M = Math.max(W, H);
  const hips = [];
  for (const t of [0.3, 0.7]) {
    const e = edgesAt(geo, t);
    const z = (H / 2 - e.y) / M;
    // Un peu à l'intérieur du trait : la patte sort de dessous le corps
    const inset = Math.min(lw * 1.5, (e.x1 - e.x0) * 0.2);
    hips.push({ x: (e.x0 + inset - W / 2) / M, z }, { x: (e.x1 - inset - W / 2) / M, z });
  }
  // Encre : moyenne du quart le plus sombre des pixels opaques, assombrie si trop claire
  const hist = new Uint32Array(256);
  let n = 0;
  for (let i = 0; i < rgb.length; i += 4) {
    if (rgb[i + 3] < 200) continue;
    hist[(rgb[i] * 77 + rgb[i + 1] * 150 + rgb[i + 2] * 29) >> 8]++; n++;
  }
  let color = INK;
  if (n) {
    let acc = 0, cut = 255;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc >= n * 0.25) { cut = v; break; } }
    let r = 0, g = 0, b = 0, m = 0;
    for (let i = 0; i < rgb.length; i += 4) {
      if (rgb[i + 3] < 200) continue;
      if (((rgb[i] * 77 + rgb[i + 1] * 150 + rgb[i + 2] * 29) >> 8) > cut) continue;
      r += rgb[i]; g += rgb[i + 1]; b += rgb[i + 2]; m++;
    }
    if (m) {
      r /= m; g /= m; b /= m;
      const L = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
      const k = L > 0.32 ? 0.32 / L : 1; // une patte reste un trait foncé
      const hex = (v) => Math.round(Math.min(255, v * k)).toString(16).padStart(2, '0');
      color = `#${hex(r)}${hex(g)}${hex(b)}`;
    }
  }
  return { length: options.legs?.length ?? 'medium', color, hips };
}

/** Bords du corps à la hauteur t (0 = haut du dessin, 1 = bas), cherchés autour si la ligne est vide. */
function edgesAt(geo, t) {
  const { rows, top, bottom, W } = geo;
  const y = Math.round(top + t * (bottom - top));
  for (let d = 0; d < geo.H; d++) {
    for (const yy of [y - d, y + d]) {
      if (yy >= 0 && yy < rows.length && rows[yy]) return { y: yy, x0: rows[yy][0], x1: rows[yy][1] };
    }
  }
  return { y, x0: 0, x1: W - 1 };
}

/**
 * Dessine l'appendice. `layer` : 'under' (sous le corps : roues,
 * chenilles, ailes) ou 'over' (par-dessus : hélice).
 */
function drawAppendage(ctx, geo, o, phase, layer) {
  const TAU = Math.PI * 2;
  const { ox, oy, base, lw } = geo;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = lw;

  switch (o.move) {
    case 'legs': // pattes procédurales en 3D (LegRig) : rien dans l'image
      return;

    case 'wheels': {
      if (layer !== 'under') return;
      const ww = base * 0.2, wh = base * 0.32;
      for (const t of [0.22, 0.78]) {
        const e = edgesAt(geo, t);
        for (const side of [-1, 1]) {
          const edge = ox + (side < 0 ? e.x0 : e.x1);
          const cx = edge + side * ww * 0.45, cy = oy + e.y;
          // Essieu
          ctx.beginPath(); ctx.moveTo(edge - side * lw, cy); ctx.lineTo(cx, cy); ctx.stroke();
          drawTrack(ctx, cx - ww / 2, cy - wh / 2, ww, wh, ww * 0.4, phase, lw, 4);
        }
      }
      return;
    }

    case 'treads': {
      if (layer !== 'under') return;
      const tw = base * 0.22;
      const eTop = edgesAt(geo, 0.12), eBot = edgesAt(geo, 0.88), eMid = edgesAt(geo, 0.5);
      const y0 = oy + eTop.y, y1 = oy + eBot.y;
      for (const side of [-1, 1]) {
        const edge = ox + (side < 0 ? Math.min(eTop.x0, eMid.x0, eBot.x0) : Math.max(eTop.x1, eMid.x1, eBot.x1));
        const cx = edge + side * tw * 0.3;
        drawTrack(ctx, cx - tw / 2, y0, tw, y1 - y0, tw * 0.45, phase, lw, Math.max(5, Math.round((y1 - y0) / (tw * 0.42))));
        // Galets visibles entre les maillons
        ctx.save();
        ctx.fillStyle = '#8a8a8a';
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.arc(cx, y0 + (y1 - y0) * (0.2 + 0.3 * k), tw * 0.16, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      return;
    }

    case 'wings': {
      if (layer !== 'under') return;
      const e = edgesAt(geo, 0.32);
      const cx = ox + (e.x0 + e.x1) / 2, cy = oy + e.y;
      const wl = base * 0.95, wwid = base * 0.36;
      // Battement : l'aile balaie d'avant en arrière et se raccourcit (vue de dessus)
      const beat = Math.sin(TAU * phase);
      const ang = (1.0 + 0.35 * beat);                  // depuis l'arrière, vers l'extérieur
      const len = wl * (0.82 + 0.18 * Math.cos(TAU * phase));
      for (const side of [-1, 1]) {
        const a = Math.PI / 2 - side * ang;               // direction de l'aile (y vers le bas = arrière)
        const dx = Math.cos(a), dy = Math.sin(a);
        const mx = cx + dx * len / 2, my = cy + dy * len / 2;
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.beginPath();
        ctx.ellipse(0, 0, len / 2, wwid / 2, 0, 0, TAU);
        ctx.fillStyle = 'rgba(205, 228, 255, 0.62)';
        ctx.fill();
        ctx.lineWidth = lw * 0.7;
        ctx.stroke();
        // Nervures
        ctx.lineWidth = lw * 0.4;
        ctx.globalAlpha = 0.6;
        ctx.beginPath();
        ctx.moveTo(-len / 2, 0); ctx.quadraticCurveTo(0, -wwid * 0.15, len * 0.42, -wwid * 0.12);
        ctx.moveTo(-len / 2, 0); ctx.quadraticCurveTo(0, wwid * 0.2, len * 0.38, wwid * 0.2);
        ctx.moveTo(-len * 0.1, -wwid * 0.05); ctx.lineTo(len * 0.05, wwid * 0.32);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    case 'rotor': {
      if (layer !== 'over') return;
      const e = edgesAt(geo, 0.4);
      const cx = ox + (e.x0 + e.x1) / 2, cy = oy + e.y;
      const R = base * 0.85, bw = base * 0.075;
      // Disque flou
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fill();
      ctx.lineWidth = lw * 0.35;
      ctx.strokeStyle = 'rgba(27, 27, 27, 0.35)';
      ctx.stroke();
      ctx.restore();
      // Pales (2, symétriques : une demi-rotation par cycle)
      const a = Math.PI * phase;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a);
      ctx.fillStyle = '#3a3a3a';
      ctx.lineWidth = lw * 0.5;
      for (const s of [-1, 1]) {
        roundRect(ctx, s > 0 ? 0 : -R, -bw / 2, R, bw, bw / 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
      // Moyeu
      ctx.beginPath();
      ctx.arc(cx, cy, bw * 0.9, 0, TAU);
      ctx.fillStyle = INK;
      ctx.fill();
      return;
    }

    default: // crawl, hover : le dessin seul
  }
}

/** Roue ou chenille vue de dessus : bande sombre aux stries qui défilent. */
function drawTrack(ctx, x, y, w, h, r, phase, lw, stripes) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = '#2b2b2b';
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = '#6d6d6d';
  ctx.lineWidth = Math.max(1, lw * 0.45);
  const gap = h / stripes;
  const off = phase * gap;
  ctx.beginPath();
  for (let k = -1; k <= stripes; k++) {
    const yy = y + k * gap + off;
    ctx.moveTo(x, yy); ctx.lineTo(x + w, yy);
  }
  ctx.stroke();
  ctx.restore();
  ctx.save();
  roundRect(ctx, x, y, w, h, r);
  ctx.lineWidth = lw * 0.8;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
