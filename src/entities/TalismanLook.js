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
//   - Cord          : H.1, cordon qui pend sous le bijou (perles + plume)
// ============================================================

import * as THREE from 'three';
import { METALS, BEADS, FEATHERS } from '../config/talismans.js';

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

// -------------------------------------------------------
// H.1 — Cordon qui pend sous un bijou : perles + plume
// -------------------------------------------------------

/** Réglages du cordon (unités visage, largeur du visage ≈ 1). */
export const CORD = {
  start:      JEWEL_RADIUS * 0.9, // du centre du bijou à l'attache du cordon
  spacing:    0.022,              // entre deux perles
  featherGap: 0.016,              // dernière perle → attache de la plume
  featherLen: 0.05,               // longueur de base d'une plume (× shape.len)
  lift:       0.0075,             // décollement des perles au-dessus de la peau
  lineLift:   0.004,              // décollement du fil
  lineWidth:  0.0035,
  stiffness:  90,                 // ressort vers la position de repos (1/s²)
  damping:    11,                 // amortissement (1/s) : un peu sous le critique (≈ 19) → léger balancement
};
const CORD_COLOR = 0x3b2716;
const RIM_COLOR  = 0x241608;
const MAX_NODES  = 12;

const _t  = new THREE.Vector3();
const _x  = new THREE.Vector3();
const _z  = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _UPV = new THREE.Vector3(0, 1, 0);

/** Une perle : corps coloré + liseré sombre (lisible sur la peau). Repère : Y = normale. */
function buildBead(color) {
  const g = new THREE.Group();
  const rim = new THREE.Mesh(_pearlGeo, new THREE.MeshBasicMaterial({ color: RIM_COLOR, ...SKIN_OFFSET }));
  rim.scale.set(0.0108, 0.005, 0.0108);
  rim.position.y = -0.0015;
  const body = new THREE.Mesh(_pearlGeo, new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 0.35, roughness: 0.28, metalness: 0.1, ...SKIN_OFFSET,
  }));
  body.scale.set(0.0085, 0.006, 0.0085);
  g.add(rim, body);
  g.userData.body = body.material;
  return g;
}

/** Contour d'une plume (plan XY, base en 0, pointe en +Y). */
function vanePath(target, L, w, fork) {
  target.moveTo(0, 0);
  target.bezierCurveTo(-w * 0.9, L * 0.12, -w * 1.05, L * 0.62, fork ? -w * 0.5 : 0, L);
  if (fork) { target.lineTo(0, L * 0.78); target.lineTo(w * 0.5, L); }
  target.bezierCurveTo(w * 1.05, L * 0.62, w * 0.9, L * 0.12, 0, 0);
  return target;
}

/** Demi-largeur approchée de la plume à la hauteur y (pour les barres). */
const vaneHalf = (y, L, w) => w * 0.98 * Math.sin(Math.PI * Math.min(1, Math.max(0, y / L)) * 0.92);

function rect(x0, y0, x1, y1) {
  const s = new THREE.Shape();
  s.moveTo(x0, y0); s.lineTo(x1, y0); s.lineTo(x1, y1); s.lineTo(x0, y1); s.closePath();
  return s;
}

/**
 * Une plume à plat : liseré, vane, barres (faucon, pic…), œil (paon), rachis.
 * Repère : Y = normale de la peau, la plume s'étend vers −Z (tournée par Cord).
 */
function buildFeather(def) {
  const { len = 1, width = 0.32, fork = false, eye = null, bars = null } = def.shape;
  const L = CORD.featherLen * len, w = L * width;
  const g = new THREE.Group();
  const layer = (shapes, color, y, scale = 1) => {
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, ...SKIN_OFFSET });
    const mesh = new THREE.Mesh(flatGeometry(shapes, scale), mat);
    mesh.position.y = y;
    g.add(mesh);
    return mesh;
  };
  // Liseré : la vane un peu élargie, sombre
  const rim = layer([vanePath(new THREE.Shape(), L * 1.06, w * 1.2, fork)], RIM_COLOR, 0);
  rim.geometry.translate(0, 0, L * 0.03); // un peu avant la base (forme +Y = −Z local)
  const vane = layer([vanePath(new THREE.Shape(), L, w, fork)], def.color, 0.0008);
  vane.material = new THREE.MeshStandardMaterial({
    color: def.color, emissive: def.color, emissiveIntensity: 0.3, roughness: 0.6,
    side: THREE.DoubleSide, ...SKIN_OFFSET,
  });
  if (bars != null) {
    const strips = [0.3, 0.48, 0.66].map(k => {
      const y = L * k, h = vaneHalf(y, L, w) * 0.85;
      return rect(-h, y, h, y + L * 0.055);
    });
    layer(strips, bars, 0.0014);
  }
  if (eye != null) {
    const c = new THREE.Shape(); c.absarc(0, L * 0.74, w * 0.62, 0, Math.PI * 2, false);
    const d = new THREE.Shape(); d.absarc(0, L * 0.74, w * 0.36, 0, Math.PI * 2, false);
    layer([c], 0xd9b23a, 0.0014);
    layer([d], eye, 0.002);
  }
  // Rachis : tige sombre, qui remonte un peu sur le fil
  layer([rect(-w * 0.07, -L * 0.14, w * 0.07, L * 0.93)], RIM_COLOR, 0.0026);
  return g;
}

/** Libère un groupe (géométries propres, perle partagée). */
function disposeGroup(group) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry !== _pearlGeo) o.geometry.dispose();
    o.material.dispose();
  });
}

/**
 * Cordon d'un talisman : un fil, les perles dans l'ordre où elles ont été
 * enfilées, la plume au bout. Positions en espace faceAnchor (comme le bijou).
 *
 * Nœuds : 0 = attache au bijou (fixe), puis une perle par nœud, puis
 * l'attache de la plume. TalismanSystem calcule leurs positions de repos sur
 * la peau (setTargets) ; chaque nœud y revient par un ressort amorti, ce qui
 * fait balancer le cordon quand la tête se penche. Une perle neuve part du
 * bijou et glisse jusqu'à sa place.
 */
export class Cord {
  constructor() {
    this.group = new THREE.Group();
    this.beadIds   = [];
    this.featherId = null;
    this._beads    = [];   // groupes des perles
    this._feather  = null; // groupe de la plume
    /** @type {{ pos: THREE.Vector3, vel: THREE.Vector3, target: THREE.Vector3, normal: THREE.Vector3, placed: boolean }[]} */
    this.nodes = [];

    const pos = new Float32Array(MAX_NODES * 2 * 3);
    const idx = [];
    for (let i = 0; i < MAX_NODES - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geometry.setIndex(idx);
    this.lineMat = new THREE.MeshBasicMaterial({ color: CORD_COLOR, side: THREE.DoubleSide, ...SKIN_OFFSET });
    this.line = new THREE.Mesh(this.geometry, this.lineMat);
    this.line.frustumCulled = false;
    this.group.add(this.line);
  }

  /** Nœuds du cordon : attache + perles + attache de la plume. */
  get nodeCount() { return 1 + this.beadIds.length + (this.featherId ? 1 : 0); }

  /** Distances le long du cordon, du centre du bijou à chaque nœud (pour la marche sur la peau). */
  steps() {
    const out = [CORD.start];
    for (let i = 0; i < this.beadIds.length; i++) out.push(CORD.spacing);
    if (this.featherId) out.push(this.beadIds.length ? CORD.featherGap : CORD.spacing * 0.6);
    return out;
  }

  /**
   * Perles et plume à porter. Les nouvelles s'ajoutent au bout (une perle
   * part du bijou et glisse) ; un cordon différent est refait en entier.
   */
  setItems(beadIds, featherId) {
    const prefix = this.beadIds.every((id, i) => beadIds[i] === id)
      && (!this.featherId || this.featherId === featherId);
    if (!prefix) this._clearItems();

    for (let i = this._beads.length; i < beadIds.length; i++) {
      const b = buildBead(BEADS[beadIds[i]]?.color ?? 0xffffff);
      b.visible = false; // jusqu'au premier placement
      this.group.add(b);
      this._beads.push(b);
    }
    if (featherId && !this._feather) {
      this._feather = buildFeather(FEATHERS[featherId]);
      this._feather.visible = false;
      this.group.add(this._feather);
    }
    this.beadIds = [...beadIds];
    this.featherId = featherId ?? null;

    // Nœuds : les nouveaux partent de l'attache (glissent le long du fil)
    const n = this.nodeCount;
    while (this.nodes.length < n) {
      const from = this.nodes[0];
      this.nodes.push({
        pos: from ? from.pos.clone() : new THREE.Vector3(),
        vel: new THREE.Vector3(),
        target: new THREE.Vector3(),
        normal: new THREE.Vector3(0, 1, 0),
        placed: !!from,
      });
    }
    // La plume suit toujours la dernière perle : son nœud est le dernier
    this.nodes.length = n;
  }

  _clearItems() {
    for (const b of this._beads) { this.group.remove(b); disposeGroup(b); }
    if (this._feather) { this.group.remove(this._feather); disposeGroup(this._feather); }
    this._beads = [];
    this._feather = null;
    this.beadIds = [];
    this.featherId = null;
    this.nodes.length = Math.min(this.nodes.length, 1);
  }

  /**
   * Positions de repos sur la peau (une par nœud), calculées par TalismanSystem.
   * @param {{ point: THREE.Vector3, normal: THREE.Vector3 }[]} path
   */
  setTargets(path) {
    for (let i = 0; i < this.nodes.length && i < path.length; i++) {
      const node = this.nodes[i];
      node.normal.copy(path[i].normal);
      node.target.copy(path[i].point).addScaledVector(path[i].normal, i === 0 ? CORD.lineLift : CORD.lift);
      if (!node.placed) { node.pos.copy(node.target); node.vel.set(0, 0, 0); node.placed = true; }
    }
  }

  /** Ressorts + pose des perles, de la plume et du fil. */
  update(dt) {
    const nodes = this.nodes;
    if (!nodes.length || !nodes[0].placed) return;
    const k = CORD.stiffness, c = CORD.damping;
    const h = Math.min(dt, 0.05);
    nodes[0].pos.copy(nodes[0].target);
    for (let i = 1; i < nodes.length; i++) {
      const nd = nodes[i];
      _t.subVectors(nd.target, nd.pos).multiplyScalar(k).addScaledVector(nd.vel, -c);
      nd.vel.addScaledVector(_t, h);
      nd.pos.addScaledVector(nd.vel, h);
    }

    // Perles
    for (let i = 0; i < this._beads.length; i++) {
      const nd = nodes[i + 1], b = this._beads[i];
      if (!nd) { b.visible = false; continue; }
      b.visible = true;
      b.position.copy(nd.pos);
      b.quaternion.setFromUnitVectors(_UPV, nd.normal);
    }

    // Plume : au dernier nœud, tournée dans le sens du fil
    if (this._feather) {
      const last = nodes[nodes.length - 1], prev = nodes[nodes.length - 2] ?? nodes[0];
      const n = last.normal;
      _z.subVectors(last.pos, prev.pos);
      _z.addScaledVector(n, -_z.dot(n));                 // dans le plan de la peau
      if (_z.lengthSq() < 1e-10) _z.set(0, -1, 0).addScaledVector(n, n.y);
      _z.normalize().negate();                           // forme : +Y → −Z local ; on veut −Z local = sens du fil
      _x.crossVectors(n, _z).normalize();
      _m4.makeBasis(_x, n, _z);
      this._feather.position.copy(last.pos).addScaledVector(n, CORD.lineLift - CORD.lift);
      this._feather.quaternion.setFromRotationMatrix(_m4);
      this._feather.visible = true;
    }

    // Fil : ruban ouvert de l'attache au dernier nœud
    const arr = this.geometry.attributes.position.array;
    const half = CORD.lineWidth / 2;
    const count = Math.min(nodes.length, MAX_NODES);
    for (let i = 0; i < count; i++) {
      const a = nodes[Math.max(0, i - 1)].pos, b = nodes[Math.min(count - 1, i + 1)].pos;
      const p = _a.copy(nodes[i].pos).addScaledVector(nodes[i].normal, CORD.lineLift - (i === 0 ? CORD.lineLift : CORD.lift));
      _b.subVectors(b, a);
      _w.crossVectors(nodes[i].normal, _b);
      if (_w.lengthSq() < 1e-12) _w.set(1, 0, 0);
      _w.normalize().multiplyScalar(half);
      arr.set([p.x - _w.x, p.y - _w.y, p.z - _w.z, p.x + _w.x, p.y + _w.y, p.z + _w.z], i * 6);
    }
    this.geometry.setDrawRange(0, Math.max(0, count - 1) * 6);
    this.geometry.attributes.position.needsUpdate = true;
    this.line.visible = count > 1;
  }

  dispose() {
    this.group.parent?.remove(this.group);
    this._clearItems();
    this.geometry.dispose();
    this.lineMat.dispose();
  }
}
