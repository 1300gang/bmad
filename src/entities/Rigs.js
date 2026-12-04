// ============================================================
// Rigs — appendices procéduraux en 3D (F.4)
//
//   makeRig(spec, body)  : pattes (LegRig) ou roues (WheelRig) d'après
//                          la composition du dessin (MauLook → look.rig)
//   RigRenderer          : dessine les appendices de TOUS les maux avec
//                          une poignée d'appels de dessin (instances) :
//                          tubes, rotules, roues (anneau + rayons + moyeu),
//                          intérieur blanc des roues
//
// Chaque rig se dessine lui-même : rig.draw(renderer, couleur) appelle
// renderer.segment(), .joint(), .wheel().
// ============================================================

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LegRig } from './LegRig.js';
import { WheelRig, WHEEL_TUBE } from './WheelRig.js';

/**
 * @param {{ kind: 'legs'|'wheels', mounts?: {x:number,z:number}[], length?: string }|null} spec
 * @param {number} body  Taille du corps (unités)
 * @returns {LegRig|WheelRig|null}
 */
export function makeRig(spec, body) {
  if (spec?.kind === 'legs')   return new LegRig({ body, length: spec.length, hips: spec.mounts });
  if (spec?.kind === 'wheels') return new WheelRig({ body, mounts: spec.mounts });
  return null;
}

const INK = 0x1b1b1b;
const _UPY = new THREE.Vector3(0, 1, 0);
const _m   = new THREE.Matrix4();
const _s   = new THREE.Vector3();
const _p   = new THREE.Vector3();
const _d   = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _col = new THREE.Color();

/** Roue de rayon 1, axe Y : anneau + croix de rayons + moyeu (une seule géométrie). */
function wheelInkGeometry() {
  const ring = new THREE.TorusGeometry(1, WHEEL_TUBE, 10, 28).rotateX(Math.PI / 2);
  const t = 0.16;
  const spokeA = new THREE.BoxGeometry(2, t, t);
  const spokeB = new THREE.BoxGeometry(t, t, 2);
  const hub = new THREE.SphereGeometry(0.26, 12, 8).scale(1, 1.5, 1);
  const g = mergeGeometries([ring, spokeA, spokeB, hub]);
  for (const x of [ring, spokeA, spokeB, hub]) x.dispose();
  return g;
}

export class RigRenderer {
  /** @param {THREE.Object3D} parent  Même parent que les maux (faceAnchor.group) */
  constructor(parent) {
    this.parent = parent;
    this.geos = {
      segs:   new THREE.CylinderGeometry(1, 1, 1, 10, 1, true),
      joints: new THREE.SphereGeometry(1, 12, 8),
      wheels: wheelInkGeometry(),
      discs:  new THREE.CylinderGeometry(0.95, 0.95, 0.06, 24),
    };
    this.ink   = new THREE.MeshLambertMaterial({ color: 0xffffff }); // × couleur de chaque instance
    this.paper = new THREE.MeshBasicMaterial({ color: 0xf4f1ea });   // intérieur des roues : blanc papier, comme les dessins
    this.meshes = {};
    this.n = {};
    this._grow = new Set();
    for (const [k, cap] of [['segs', 256], ['joints', 384], ['wheels', 64], ['discs', 64]]) this._alloc(k, cap);
  }

  _alloc(key, capacity) {
    const old = this.meshes[key];
    if (old) { this.parent.remove(old); old.dispose(); }
    const m = new THREE.InstancedMesh(this.geos[key], key === 'discs' ? this.paper : this.ink, capacity);
    m.frustumCulled = false; // les instances bougent partout : pas de boîte englobante fiable
    m.count = 0;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (key !== 'discs') m.setColorAt(0, _col.set(INK));
    this.parent.add(m);
    this.meshes[key] = m;
  }

  /** Dessine les appendices d'une liste de { rig, color }. */
  draw(list) {
    // Place manquante à l'image précédente : capacité doublée (les instances sont réécrites à chaque image)
    for (const k of this._grow) this._alloc(k, this.meshes[k].count * 2 || 64);
    this._grow.clear();
    for (const k in this.meshes) this.n[k] = 0;
    for (const { rig, color } of list) rig.draw(this, _col.set(color ?? INK));
    for (const [k, m] of Object.entries(this.meshes)) {
      m.count = Math.min(this.n[k], m.instanceMatrix.count);
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  /** Prochaine instance libre de `key` (ou -1 : plus de place, on agrandira). */
  _next(key) {
    const i = this.n[key]++;
    if (i >= this.meshes[key].instanceMatrix.count) { this._grow.add(key); return -1; }
    return i;
  }

  /** Tube de a à b. */
  segment(a, b, r, color) {
    const i = this._next('segs');
    if (i < 0) return;
    _d.subVectors(b, a);
    const len = _d.length();
    if (len < 1e-7) _d.set(0, 1, 0); else _d.divideScalar(len);
    _rot.setFromUnitVectors(_UPY, _d);
    _p.addVectors(a, b).multiplyScalar(0.5);
    _m.compose(_p, _rot, _s.set(r, Math.max(len, 1e-6), r));
    this.meshes.segs.setMatrixAt(i, _m);
    this.meshes.segs.setColorAt(i, color);
  }

  /** Rotule (sphère) en p. */
  joint(p, r, color) {
    const i = this._next('joints');
    if (i < 0) return;
    _m.makeScale(r, r, r).setPosition(p);
    this.meshes.joints.setMatrixAt(i, _m);
    this.meshes.joints.setColorAt(i, color);
  }

  /** Roue : `matrix` place une roue de rayon 1 d'axe Y (WheelRig.wheelMatrix). */
  wheel(matrix, color) {
    const i = this._next('wheels');
    if (i >= 0) {
      this.meshes.wheels.setMatrixAt(i, matrix);
      this.meshes.wheels.setColorAt(i, color);
    }
    const j = this._next('discs');
    if (j >= 0) this.meshes.discs.setMatrixAt(j, matrix);
  }

  dispose() {
    for (const m of Object.values(this.meshes)) { this.parent.remove(m); m.dispose(); }
    for (const g of Object.values(this.geos)) g.dispose();
    this.ink.dispose(); this.paper.dispose();
  }
}
