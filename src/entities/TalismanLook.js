// ============================================================
// TalismanLook — apparence des talismans (E.3)
//
// Séparé des règles (TalismanSystem) : un talisman est un BIJOU DE
// VISAGE plat, posé sur la peau. Formes simples, or ou ivoire, liseré
// sombre pour rester lisible sur la peau, perle centrale à la couleur
// de sa fonction.
//
// Repère local d'un bijou : Y = normale de la peau, forme dans le plan XZ.
//
// Aussi ici :
//   - SurfaceRibbon : ruban qui épouse la peau (portée, aura, onde)
//   - OrganHalo     : couronne de perles autour d'un organe (bouclier)
// ============================================================

import * as THREE from 'three';
import { METALS } from '../config/talismans.js';

/** Rayon d'un bijou (unités visage, largeur du visage ≈ 1). */
export const JEWEL_RADIUS = 0.05;

// Tire les bijoux vers la caméra : pas rognés par la peau sur les zones courbes
const SKIN_OFFSET = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };

const _pearlGeo = new THREE.SphereGeometry(1, 14, 10);

// -------------------------------------------------------
// Formes (plan XY, +Y = haut du bijou)
// -------------------------------------------------------

function circle(r, cx = 0, cy = 0) {
  const p = new THREE.Path();
  p.absarc(cx, cy, r, 0, Math.PI * 2, false);
  return p;
}

function ringShape(rOut, rIn) {
  const s = new THREE.Shape();
  s.absarc(0, 0, rOut, 0, Math.PI * 2, false);
  s.holes.push(circle(rIn));
  return s;
}

/** Contour de bouclier (haut plat, pointe en bas). */
function aegisPath(target, k) {
  target.moveTo(-0.78 * k, 0.72 * k);
  target.quadraticCurveTo(0, 0.86 * k, 0.78 * k, 0.72 * k);
  target.lineTo(0.8 * k, 0.05 * k);
  target.quadraticCurveTo(0.72 * k, -0.62 * k, 0, -1.02 * k);
  target.quadraticCurveTo(-0.72 * k, -0.62 * k, -0.8 * k, 0.05 * k);
  target.closePath();
  return target;
}

/** Formes d'un bijou : `fill` = corps, liseré = mêmes formes agrandies. */
const SHAPES = {
  /** Épine — étoile à 4 longues pointes */
  thorn(R) {
    const s = new THREE.Shape();
    const n = 4, rIn = R * 0.28;
    for (let i = 0; i <= n * 2; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / n;
      const r = i % 2 === 0 ? R : rIn;
      if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    return [s];
  },
  /** Ancre — ondes concentriques (ralentissement) */
  ripple(R) {
    return [ringShape(R, R * 0.8), ringShape(R * 0.56, R * 0.38)];
  },
  /** Éventail — 5 lames qui s'ouvrent depuis un pivot */
  fan(R) {
    const blades = [];
    const pivotY = -R * 0.55, len = R * 1.45, w = R * 0.2;
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.42; // ±48°
      const s = new THREE.Shape();
      const c = Math.cos(a), sn = Math.sin(a);
      const pt = (x, y) => [x * c - y * sn, pivotY + x * sn + y * c];
      s.moveTo(...pt(-w * 0.35, 0));
      s.lineTo(...pt(-w / 2, len * 0.82));
      s.quadraticCurveTo(...pt(0, len * 1.08), ...pt(w / 2, len * 0.82));
      s.lineTo(...pt(w * 0.35, 0));
      s.closePath();
      blades.push(s);
    }
    return blades;
  },
  /** Égide — bouclier évidé + petit bouclier plein au centre */
  aegis(R) {
    const outer = aegisPath(new THREE.Shape(), R);
    outer.holes.push(aegisPath(new THREE.Path(), R * 0.74));
    const inner = aegisPath(new THREE.Shape(), R * 0.42);
    return [outer, inner];
  },
};

function flatGeometry(shapes, scale = 1) {
  const g = new THREE.ShapeGeometry(shapes, 10);
  if (scale !== 1) g.scale(scale, scale, 1);
  g.rotateX(-Math.PI / 2); // plan XY → plan XZ, normale = +Y (peau)
  return g;
}

/**
 * Construit un bijou de talisman.
 * @param {{ shape: string, metal: string }} look
 * @param {number} fxColor  Couleur de la perle (fonction)
 * @param {{ ghost?: boolean }} [opts]  ghost = aperçu de placement (transparent)
 * @returns {THREE.Group}  userData.fill / pearl : matériaux à animer
 */
export function buildJewel(look, fxColor, { ghost = false } = {}) {
  const metal  = METALS[look.metal] ?? METALS.gold;
  const shapes = (SHAPES[look.shape] ?? SHAPES.thorn)(JEWEL_RADIUS);
  const common = { transparent: ghost, opacity: ghost ? 0.55 : 1, depthWrite: !ghost, ...SKIN_OFFSET };

  const group = new THREE.Group();

  // Liseré sombre : mêmes formes un peu agrandies, juste sous le corps
  const rimMat = new THREE.MeshBasicMaterial({ color: metal.rim, side: THREE.DoubleSide, ...common });
  const rim = new THREE.Mesh(flatGeometry(shapes, 1.16), rimMat);
  group.add(rim);

  // Corps du bijou, légèrement éclairé pour un aspect métal / nacre
  const fillMat = new THREE.MeshStandardMaterial({
    color: metal.fill, emissive: metal.fill, emissiveIntensity: 0.28,
    metalness: look.metal === 'gold' ? 0.45 : 0.05, roughness: 0.35,
    side: THREE.DoubleSide, ...common,
  });
  const fill = new THREE.Mesh(flatGeometry(shapes), fillMat);
  fill.position.y = 0.0015;
  group.add(fill);

  // Perle centrale : couleur de la fonction
  const pearlMat = new THREE.MeshStandardMaterial({
    color: fxColor, emissive: fxColor, emissiveIntensity: 0.45, roughness: 0.25,
    transparent: ghost, opacity: ghost ? 0.6 : 1, depthWrite: !ghost,
  });
  const pearl = new THREE.Mesh(_pearlGeo, pearlMat);
  pearl.scale.set(0.012, 0.007, 0.012);
  pearl.position.y = 0.004;
  group.add(pearl);

  group.userData = { fill: fillMat, pearl: pearlMat, baseEmissive: 0.28 };
  return group;
}

/** Libère un bijou (géométries propres, perle partagée). */
export function disposeJewel(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry !== _pearlGeo) o.geometry.dispose();
    o.material.dispose();
  });
}

// -------------------------------------------------------
// Ruban posé sur la peau
// -------------------------------------------------------

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _w = new THREE.Vector3();

/**
 * Ruban fermé qui suit une suite de points de peau (avec leurs normales).
 * Les points viennent de TalismanSystem.surfaceRing().
 */
export class SurfaceRibbon {
  constructor(count, color, { width = 0.008, opacity = 0.6 } = {}) {
    this.count = count;
    this.width = width;
    const pos = new Float32Array(count * 2 * 3);
    const idx = [];
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      idx.push(i * 2, i * 2 + 1, j * 2, j * 2, i * 2 + 1, j * 2 + 1);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geometry.setIndex(idx);
    this.material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...SKIN_OFFSET,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  /**
   * @param {THREE.Vector3[]} pts   points de peau
   * @param {THREE.Vector3[]} nrm   normales
   * @param {number} [lift]         décollement au-dessus de la peau
   * @param {THREE.Vector3} [center] si fourni : interpolation centre → anneau (onde)
   * @param {number} [t]            fraction 0..1 de l'interpolation
   */
  setPoints(pts, nrm, lift = 0.006, center = null, t = 1) {
    const arr = this.geometry.attributes.position.array;
    const n = this.count;
    const half = this.width / 2;
    for (let i = 0; i < n; i++) {
      const p = center ? _a.copy(center).lerp(pts[i], t) : _a.copy(pts[i]);
      p.addScaledVector(nrm[i], lift);
      // Direction de largeur = normale × tangente du ruban
      _b.subVectors(pts[(i + 1) % n], pts[(i + n - 1) % n]);
      _w.crossVectors(nrm[i], _b);
      if (_w.lengthSq() < 1e-12) _w.set(1, 0, 0);
      _w.normalize().multiplyScalar(half);
      arr.set([p.x - _w.x, p.y - _w.y, p.z - _w.z, p.x + _w.x, p.y + _w.y, p.z + _w.z], i * 6);
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.computeBoundingSphere();
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}

// -------------------------------------------------------
// Couronne de bouclier autour d'un organe
// -------------------------------------------------------

export const HALO_PEARLS = 12;

/**
 * Couronne de perles : le nombre de perles allumées = état du bouclier.
 * Positions = décalages (espace faceAnchor) depuis le point de l'organe.
 */
export class OrganHalo {
  constructor(color, { ghost = false } = {}) {
    this.group = new THREE.Group();
    this.material = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: ghost ? 0.45 : 0.95, depthWrite: false,
    });
    this.pearls = [];
    for (let i = 0; i < HALO_PEARLS; i++) {
      const p = new THREE.Mesh(_pearlGeo, this.material);
      p.scale.setScalar(ghost ? 0.007 : 0.009);
      this.pearls.push(p);
      this.group.add(p);
    }
    this.baseScale = this.pearls[0].scale.x;
    this.pulse = 0;
    this.hasLayout = false;
  }

  /** @param {THREE.Vector3[]} offsets  un décalage par perle */
  setLayout(offsets) {
    offsets.forEach((o, i) => this.pearls[i]?.position.copy(o));
    this.hasLayout = true;
  }

  /** @param {number} frac  0..1, part du bouclier restante */
  setFill(frac) {
    const lit = Math.ceil(HALO_PEARLS * Math.max(0, Math.min(1, frac)) - 1e-6);
    this.pearls.forEach((p, i) => { p.visible = i < lit; });
  }

  update(dt) {
    this.pulse = Math.max(0, this.pulse - dt * 3);
    const s = this.baseScale * (1 + 0.8 * this.pulse);
    for (const p of this.pearls) p.scale.setScalar(s);
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this.material.dispose();
  }
}
