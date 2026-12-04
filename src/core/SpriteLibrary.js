// ============================================================
// SpriteLibrary — dessins des maux en textures (E.2)
//
// N'importe quelle image fait l'affaire : PNG, SVG, ou data URL
// (phase 2 : dessin scanné ou dessiné dans l'éditeur).
// L'image est redessinée dans un canvas (plus grand côté = 256 px),
// ce qui donne une taille de texture maîtrisée et marche pareil sur iOS
// pour le SVG et le PNG.
//
// Les textures sont partagées entre tous les maux qui ont le même
// dessin : ne JAMAIS les disposer depuis un ennemi.
// ============================================================

import * as THREE from 'three';

const MAX_PX = 256;

/** url → { texture, aspect, ok } */
const loaded  = new Map();
/** url → Promise */
const pending = new Map();
/** couleur → entrée de secours */
const fallbacks = new Map();

/**
 * Charge un dessin (une seule fois par URL).
 * @returns {Promise<{ texture: THREE.Texture, aspect: number, ok: boolean }>}
 */
export function loadSprite(url) {
  if (loaded.has(url))  return Promise.resolve(loaded.get(url));
  if (pending.has(url)) return pending.get(url);

  const p = new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w0 = img.naturalWidth  || img.width  || MAX_PX;
      const h0 = img.naturalHeight || img.height || MAX_PX;
      const k  = MAX_PX / Math.max(w0, h0);
      const canvas = document.createElement('canvas');
      canvas.width  = Math.max(1, Math.round(w0 * k));
      canvas.height = Math.max(1, Math.round(h0 * k));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const entry = { texture, aspect: canvas.width / canvas.height, ok: true };
      loaded.set(url, entry);
      pending.delete(url);
      resolve(entry);
    };
    img.onerror = () => {
      pending.delete(url);
      reject(new Error(`[BMAD] Dessin introuvable : ${url}`));
    };
    img.src = url;
  });
  pending.set(url, p);
  return p;
}

/** Précharge une liste de dessins ; un échec ne bloque pas les autres. */
export async function preloadSprites(urls) {
  const results = await Promise.allSettled([...new Set(urls)].map(loadSprite));
  for (const r of results) if (r.status === 'rejected') console.warn(r.reason.message);
}

/**
 * Dessin prêt à l'emploi. Si l'image n'est pas (encore) chargée ou a
 * échoué, renvoie un rond coloré de secours.
 */
export function getSprite(url, fallbackColor = 0xff3366) {
  return (url && loaded.get(url)) || fallbackSprite(fallbackColor);
}

/** Rond coloré cerclé de noir (dessin de secours). */
export function fallbackSprite(color = 0xff3366) {
  if (fallbacks.has(color)) return fallbacks.get(color);
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.beginPath();
  ctx.arc(64, 64, 52, 0, Math.PI * 2);
  ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#1b1b1b';
  ctx.stroke();
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const entry = { texture, aspect: 1, ok: false };
  fallbacks.set(color, entry);
  return entry;
}
