// ============================================================
// DebugRoutes — visualisation des routes et des normales (E.0)
//
// Touche R (clavier) ou bouton 🐞 du HUD (téléphone).
//
//   • fil de fer vert  : la surface de la tête utilisée pour les calculs
//   • point magenta    : le centre de la tête (origine des projections)
//   • trait plein      : route PRÉVUE de chaque ennemi jusqu'à son organe
//   • trait pâle       : trajet RÉEL déjà parcouru (traînée)
//   • flèches jaunes   : normale sous chaque rampant
//   • flèches cyan     : normale de chaque emplacement de talisman
//   • flèches vertes   : axe « haut » de chaque talisman posé
//   • flèches rouges   : normale de chaque organe (point visé par les ennemis)
//
// Une flèche qui rentre dans la tête = orientation fausse.
// ============================================================

import * as THREE from 'three';
import { Enemy } from '../entities/Enemy.js';

const TRAIL_POINTS   = 90;
const ROUTE_POINTS   = 160;
const TRAIL_INTERVAL = 0.04;   // s entre deux points de traînée
const LIFT           = 0.008;  // décollement des traits au-dessus de la peau
const _UP  = new THREE.Vector3(0, 1, 0);
const _v   = new THREE.Vector3();
const _out = new THREE.Vector3();

export class DebugRoutes {
  constructor({ parentGroup, surface, enemySystem, talismanSystem }) {
    this.parentGroup = parentGroup;
    this.surface     = surface;
    this.enemySystem = enemySystem;
    this.talismanSystem = talismanSystem;
    this.enabled     = false;

    this.group = new THREE.Group();
    this.group.visible = false;
    parentGroup.add(this.group);

    this._wire = null;
    this._wireVersion = -1;
    this._center = new THREE.Mesh(
      new THREE.SphereGeometry(0.02, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xff00ff, depthTest: false, transparent: true, opacity: 0.8 })
    );
    this.group.add(this._center);

    this._tracks = new Map();       // enemy → { trail, route, arrow, pts, sampleT }
    this._slotArrows  = [];
    this._towerArrows = new Map();  // tower → ArrowHelper
    this._organArrows = {};
    this._rr = 0;                   // round-robin pour la prédiction
  }

  toggle() { this.setEnabled(!this.enabled); return this.enabled; }

  setEnabled(on) {
    this.enabled = on;
    this.group.visible = on;
    if (!on) this._clearTracks();
  }

  update(dt) {
    if (!this.enabled) return;
    this._syncWireframe();
    this._center.position.copy(this.surface.center);
    this._updateEnemies(dt);
    this._updateSlotArrows();
    this._updateTowerArrows();
    this._updateOrganArrows();
  }

  // -------------------------------------------------------

  _syncWireframe() {
    if (this._wireVersion === this.surface.version) return;
    if (this._wire) { this.group.remove(this._wire); this._wire.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
    this._wire = this.surface.buildWireframe();
    this.group.add(this._wire);
    this._wireVersion = this.surface.version;
  }

  _updateEnemies(dt) {
    const enemies = this.enemySystem.enemies;
    const alive = new Set(enemies);

    // Nettoie les ennemis disparus
    for (const [e, tr] of this._tracks) if (!alive.has(e)) this._removeTrack(e, tr);

    for (const e of enemies) {
      let tr = this._tracks.get(e);
      if (!tr) tr = this._addTrack(e);

      // Traînée : trajet réel
      tr.sampleT -= dt;
      if (tr.sampleT <= 0) {
        tr.sampleT = TRAIL_INTERVAL;
        tr.pts.push(this._groundPoint(e, new THREE.Vector3()));
        if (tr.pts.length > TRAIL_POINTS) tr.pts.shift();
        DebugRoutes._setLine(tr.trail, tr.pts);
      }

      // Flèche normale sous les rampants
      if (!e.isFlyer && e.motion) {
        tr.arrow.visible = true;
        tr.arrow.position.copy(e.motion.pos);
        tr.arrow.setDirection(e.motion.n);
      } else {
        tr.arrow.visible = false;
      }
    }

    // Route prévue : recalculée pour 2 ennemis par frame (coût borné)
    for (let k = 0; k < Math.min(2, enemies.length); k++) {
      this._rr = (this._rr + 1) % enemies.length;
      const e = enemies[this._rr];
      this._predict(e, this._tracks.get(e));
    }
  }

  /** Simule le déplacement futur de l'ennemi avec les mêmes fonctions que le jeu. */
  _predict(e, tr) {
    const target = e.getTarget?.();
    if (!target || !e.motion) return;
    const m = Enemy.cloneMotion(e.motion);
    const pts = [];

    if (e.isFlyer) {
      pts.push(e.mesh.position.clone());
      for (let i = 0; i < ROUTE_POINTS - 1; i++) {
        Enemy.stepFlyer(m, 0.12, target, this.surface, _out);
        pts.push(_out.clone());
        if (m.r < 0.005) break;
      }
    } else {
      pts.push(m.pos.clone().addScaledVector(m.n, LIFT));
      for (let i = 0; i < ROUTE_POINTS - 1; i++) {
        Enemy.stepCrawler(m, target.point, e.stopDistance, 0.015, this.surface);
        pts.push(m.pos.clone().addScaledVector(m.n, LIFT));
        if (m.arrived) break;
      }
    }
    DebugRoutes._setLine(tr.route, pts);
  }

  _groundPoint(e, out) {
    if (!e.isFlyer && e.motion) return out.copy(e.motion.pos).addScaledVector(e.motion.n, LIFT);
    return out.copy(e.mesh.position);
  }

  _addTrack(e) {
    const color = e.config.color;
    const tr = {
      trail: DebugRoutes._makeLine(TRAIL_POINTS, color, 0.35),
      route: DebugRoutes._makeLine(ROUTE_POINTS, color, 0.95),
      arrow: new THREE.ArrowHelper(_UP, new THREE.Vector3(), 0.06, 0xffee00, 0.02, 0.012),
      pts: [],
      sampleT: 0,
    };
    this.group.add(tr.trail, tr.route, tr.arrow);
    this._tracks.set(e, tr);
    return tr;
  }

  _removeTrack(e, tr) {
    for (const obj of [tr.trail, tr.route]) { this.group.remove(obj); obj.geometry.dispose(); obj.material.dispose(); }
    this.group.remove(tr.arrow);
    tr.arrow.dispose?.();
    this._tracks.delete(e);
  }

  _clearTracks() {
    for (const [e, tr] of this._tracks) this._removeTrack(e, tr);
  }

  _updateSlotArrows() {
    const slots = this.talismanSystem.slots;
    while (this._slotArrows.length < slots.length) {
      const a = new THREE.ArrowHelper(_UP, new THREE.Vector3(), 0.1, 0x00e5ff, 0.03, 0.018);
      this._slotArrows.push(a);
      this.group.add(a);
    }
    slots.forEach((slot, i) => {
      const a = this._slotArrows[i];
      const hit = this.talismanSystem.slotSurface(slot);
      a.visible = !!hit;
      if (!hit) return;
      a.position.copy(hit.point);
      a.setDirection(hit.normal);
    });
  }

  _updateTowerArrows() {
    const towers = new Set(this.talismanSystem.talismans);
    for (const [t, a] of this._towerArrows) {
      if (!towers.has(t)) { this.group.remove(a); a.dispose?.(); this._towerArrows.delete(t); }
    }
    for (const t of towers) {
      let a = this._towerArrows.get(t);
      if (!a) {
        a = new THREE.ArrowHelper(_UP, new THREE.Vector3(), 0.13, 0x44ff44, 0.035, 0.02);
        this._towerArrows.set(t, a);
        this.group.add(a);
      }
      a.position.copy(t.mesh.position);
      a.setDirection(_v.copy(_UP).applyQuaternion(t.mesh.quaternion));
    }
  }

  _updateOrganArrows() {
    for (const [id, t] of Object.entries(this.enemySystem.organTargets)) {
      let a = this._organArrows[id];
      if (!a) {
        a = this._organArrows[id] = new THREE.ArrowHelper(_UP, new THREE.Vector3(), 0.08, 0xff3344, 0.025, 0.015);
        this.group.add(a);
      }
      a.position.copy(t.point);
      a.setDirection(t.normal);
    }
  }

  // -------------------------------------------------------

  static _makeLine(maxPoints, color, opacity) {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxPoints * 3), 3));
    geom.setDrawRange(0, 0);
    const line = new THREE.Line(geom, new THREE.LineBasicMaterial({
      color, transparent: true, opacity, depthWrite: false,
    }));
    line.frustumCulled = false;
    return line;
  }

  static _setLine(line, pts) {
    const attr = line.geometry.attributes.position;
    const n = Math.min(pts.length, attr.count);
    for (let i = 0; i < n; i++) attr.setXYZ(i, pts[i].x, pts[i].y, pts[i].z);
    attr.needsUpdate = true;
    line.geometry.setDrawRange(0, n);
  }
}
