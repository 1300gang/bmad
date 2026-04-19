// ============================================================
// TowerSystem — placement (C.1) + ciblage & tir (C.2)
//
// Placement flow (C.1) :
//   enterPlacementMode → handleTap → confirmPlacement / exitPlacementMode
//
// Tir flow (C.2) :
//   update(dt) → _findTarget → _fireAt → Projectile.update → takeDamage
//   Le kill flow existant (EnemySystem → enemyKilled → gold) est intact.
// ============================================================

import * as THREE from 'three';
import { clampToSurface, orientToSurface } from '../utils/SurfaceCrawler.js';
import { Projectile } from '../entities/Projectile.js';

const _worldPos  = new THREE.Vector3();
const _localPos  = new THREE.Vector3();
const _ndcPos    = new THREE.Vector3();

/** Seuil screen-space (px) pour snapper un tap vers le slot le plus proche */
const TAP_THRESHOLD_PX = 100;

export class TowerSystem extends EventTarget {
  /**
   * @param {object}             opts
   * @param {THREE.Group}        opts.parentGroup   faceAnchor.group
   * @param {THREE.Object3D}     opts.headOccluder
   * @param {THREE.Camera}       opts.camera
   */
  constructor({ parentGroup, headOccluder, camera }) {
    super();
    this.parentGroup  = parentGroup;
    this.headOccluder = headOccluder;
    this.camera       = camera;

    /** @type {Array<{anchor, config, occupied:boolean, tower:THREE.Mesh|null, marker:THREE.Mesh}>} */
    this.slots      = [];
    this.towers     = [];       // { mesh, typeDef, slotIndex, cooldown }
    this.projectiles = [];      // Projectile[]

    // Référence à l'EnemySystem (injectée par GameManager après init)
    this._enemySystem = null;

    this._placementMode      = false;
    this._selectedType       = null;   // entrée TOWER_TYPES
    this._selectedSlotIndex  = null;   // index dans this.slots
    this._ghost              = null;   // mesh semi-transparent preview
  }

  /** Injecté par GameManager après création des deux systèmes. */
  setEnemySystem(es) { this._enemySystem = es; }

  /** (towerTypeId: string) => void — câblé par GameManager pour les sons D.3 */
  onTowerFired = null;

  // -------------------------------------------------------
  // Initialisation des slots (appelé par GameManager)
  // -------------------------------------------------------

  /**
   * @param {Array<{anchor, config, marker}>} slotAnchors
   */
  initSlots(slotAnchors) {
    this.slots = slotAnchors.map(sa => ({
      anchor:   sa.anchor,
      config:   sa.config,
      marker:   sa.marker,
      occupied: false,
      tower:    null,
    }));
  }

  // -------------------------------------------------------
  // Placement mode
  // -------------------------------------------------------

  enterPlacementMode(towerTypeId, typeDef) {
    if (this._placementMode) this._cleanupGhost();

    this._placementMode     = true;
    this._selectedType      = typeDef;
    this._selectedSlotIndex = this._firstFreeSlot();

    // Ghost — mesh semi-transparent au slot courant
    this._ghost = TowerSystem._buildMesh(typeDef, true);

    // Cercle de portée — enfant du ghost, hérite de son orientation de surface
    const rangeCircle = TowerSystem._buildRangeCircle(typeDef.range, typeDef.color);
    this._ghost.add(rangeCircle);

    this.parentGroup.add(this._ghost);

    this.dispatchEvent(new CustomEvent('placementModeChanged', {
      detail: { active: true, type: typeDef }
    }));
  }

  exitPlacementMode() {
    if (!this._placementMode) return;
    this._placementMode     = false;
    this._selectedType      = null;
    this._selectedSlotIndex = null;
    this._cleanupGhost();
    this.dispatchEvent(new CustomEvent('placementModeChanged', {
      detail: { active: false }
    }));
  }

  // -------------------------------------------------------
  // Sélection de slot par tap screen-space
  // -------------------------------------------------------

  /**
   * Projette chaque slot en screen-space, sélectionne le plus proche.
   * @param {number} screenX   clientX du touch/pointer
   * @param {number} screenY   clientY du touch/pointer
   */
  handleTap(screenX, screenY) {
    if (!this._placementMode) return;

    let nearestIdx  = null;
    let nearestDist = Infinity;

    const W = window.innerWidth;
    const H = window.innerHeight;

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (slot.occupied) continue;

      // World → NDC → screen pixels
      slot.anchor.group.getWorldPosition(_ndcPos);
      _ndcPos.project(this.camera);

      const sx = (_ndcPos.x *  0.5 + 0.5) * W;
      const sy = (_ndcPos.y * -0.5 + 0.5) * H;
      const d  = Math.hypot(sx - screenX, sy - screenY);

      if (d < nearestDist) { nearestDist = d; nearestIdx = i; }
    }

    if (nearestIdx !== null && nearestDist <= TAP_THRESHOLD_PX) {
      this._selectedSlotIndex = nearestIdx;
    }
  }

  // -------------------------------------------------------
  // Confirmation de placement
  // -------------------------------------------------------

  /**
   * @param {function} spendFn  (cost:number) → boolean
   * @returns {boolean} true si la tour a été placée
   */
  confirmPlacement(spendFn) {
    if (!this._placementMode || this._selectedSlotIndex === null) return false;

    const slot    = this.slots[this._selectedSlotIndex];
    const typeDef = this._selectedType;

    if (slot.occupied) {
      this.dispatchEvent(new CustomEvent('placementFailed', { detail: { reason: 'slot_occupied' } }));
      return false;
    }

    if (!spendFn(typeDef.cost)) {
      this.dispatchEvent(new CustomEvent('placementFailed', { detail: { reason: 'not_enough_gold' } }));
      return false;
    }

    // Crée la tour réelle à la position du ghost
    const tower = TowerSystem._buildMesh(typeDef, false);
    if (this._ghost) {
      tower.position.copy(this._ghost.position);
      tower.quaternion.copy(this._ghost.quaternion);
    }
    this.parentGroup.add(tower);

    slot.occupied = true;
    slot.tower    = tower;
    // cooldown = 0 → tire dès qu'un ennemi est à portée
    this.towers.push({ mesh: tower, typeDef, slotIndex: this._selectedSlotIndex, cooldown: 0 });

    this.dispatchEvent(new CustomEvent('towerPlaced', {
      detail: { type: typeDef.id, cost: typeDef.cost, slotIndex: this._selectedSlotIndex }
    }));

    this.exitPlacementMode();
    return true;
  }

  // -------------------------------------------------------
  // Update — déplace le ghost vers le slot sélectionné
  // -------------------------------------------------------

  update(dt) {
    // ---- C.2 : ciblage + tir ----
    if (this._enemySystem) {
      const enemies = this._enemySystem.enemies;

      for (const tower of this.towers) {
        tower.cooldown -= dt;
        const target = this._findTarget(tower, enemies);
        if (target && tower.cooldown <= 0) {
          this._fireAt(tower, target);
          tower.cooldown = 1 / tower.typeDef.fireRate;
        }
      }

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const proj = this.projectiles[i];
        proj.update(dt, enemies);
        if (proj.dead) {
          proj.dispose();
          this.projectiles.splice(i, 1);
        }
      }
    }

    // ---- C.1 : déplace le ghost vers le slot sélectionné ----
    if (!this._placementMode || !this._ghost || this._selectedSlotIndex === null) return;

    const slot = this.slots[this._selectedSlotIndex];

    // Slot world → local faceAnchor
    slot.anchor.group.getWorldPosition(_worldPos);
    _localPos.copy(_worldPos);
    this.parentGroup.worldToLocal(_localPos);

    // Clamp sur la surface + offset type
    const hit = clampToSurface(_localPos, this.headOccluder, this.parentGroup,
      this._selectedType.surfaceOffset);

    if (hit) {
      this._ghost.position.copy(hit.pos);
      orientToSurface(this._ghost, hit.normal);
    } else {
      this._ghost.position.copy(_localPos);
    }
  }

  // -------------------------------------------------------
  // Helpers
  // -------------------------------------------------------

  get placementMode() { return this._placementMode; }

  _firstFreeSlot() {
    const idx = this.slots.findIndex(s => !s.occupied);
    return idx >= 0 ? idx : null;
  }

  _cleanupGhost() {
    if (!this._ghost) return;
    if (this._ghost.parent) this._ghost.parent.remove(this._ghost);
    this._ghost.geometry?.dispose();
    this._ghost.material?.dispose();
    this._ghost = null;
  }

  static _buildMesh(typeDef, isGhost = false) {
    let geometry;
    const g = typeDef.geometry;

    if (g.kind === 'cylinder') {
      geometry = new THREE.CylinderGeometry(g.radiusTop, g.radiusBottom, g.height, 10);
    } else if (g.kind === 'box') {
      geometry = new THREE.BoxGeometry(...g.size);
    } else if (g.kind === 'octahedron') {
      geometry = new THREE.OctahedronGeometry(g.radius);
    }

    const material = new THREE.MeshStandardMaterial({
      color:            typeDef.color,
      emissive:         typeDef.color,
      emissiveIntensity: isGhost ? 0.6 : 0.35,
      metalness:        0.3,
      roughness:        0.4,
      transparent:      isGhost,
      opacity:          isGhost ? 0.45 : 1.0,
      depthWrite:       !isGhost,
    });

    return new THREE.Mesh(geometry, material);
  }

  // -------------------------------------------------------
  // Cercle de portée (affiché pendant le placement)
  // -------------------------------------------------------

  static _buildRangeCircle(range, color) {
    const segs = 48;
    const pts  = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      // Cercle dans le plan XZ local du ghost (Y = normale surface après orientToSurface)
      pts.push(new THREE.Vector3(Math.cos(a) * range, 0, Math.sin(a) * range));
    }
    const geom = new THREE.BufferGeometry().setFromPoints(pts);
    const mat  = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const circle = new THREE.LineLoop(geom, mat);
    // Léger décalage pour éviter le z-fighting avec la surface
    circle.position.y = 0.003;
    return circle;
  }

  // -------------------------------------------------------
  // C.2 — Ciblage & tir
  // -------------------------------------------------------

  /**
   * Retourne l'ennemi le plus proche dans le range de la tour, ou null.
   * @param {{ mesh, typeDef, cooldown }} tower
   * @param {Enemy[]} enemies
   */
  _findTarget(tower, enemies) {
    const range = tower.typeDef.range;
    const towerPos = tower.mesh.position;
    let best = null;
    let bestDist = Infinity;

    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      const d = towerPos.distanceTo(enemy.mesh.position);
      if (d <= range && d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  /**
   * Crée un projectile depuis la tour vers la cible.
   * @param {{ mesh, typeDef }} tower
   * @param {Enemy} target
   */
  _fireAt(tower, target) {
    // Flash de canon — la tour s'illumine brièvement à chaque tir
    const mat = tower.mesh.material;
    const baseIntensity = 0.35;
    mat.emissiveIntensity = 2.0;
    clearTimeout(tower._fireFlashTimer);
    tower._fireFlashTimer = setTimeout(() => {
      if (mat) mat.emissiveIntensity = baseIntensity;
    }, 55);

    const proj = new Projectile({
      position:    tower.mesh.position.clone(),
      target,
      damage:      tower.typeDef.damage,
      color:       tower.typeDef.color,
      parentGroup: this.parentGroup,
    });
    this.projectiles.push(proj);
    this.onTowerFired?.(tower.typeDef.id);
  }

  // -------------------------------------------------------
  // Dispose
  // -------------------------------------------------------

  dispose() {
    this.exitPlacementMode();
    for (const proj of this.projectiles) proj.dispose();
    this.projectiles = [];
    for (const t of this.towers) {
      if (t.mesh.parent) t.mesh.parent.remove(t.mesh);
      t.mesh.geometry?.dispose();
      t.mesh.material?.dispose();
    }
    this.towers = [];
    this.slots  = [];
  }
}
