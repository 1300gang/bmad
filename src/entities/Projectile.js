// ============================================================
// Projectile — missile tiré par une tour (Story C.2)
//
// Homing : recalcule la direction vers la cible chaque frame.
// Si la cible meurt en vol, le projectile continue en ligne droite
// et peut toucher d'autres ennemis (ricochets accidentels).
//
// Tout se passe dans l'espace local de faceAnchor.group.
// ============================================================

import * as THREE from 'three';

const _dir = new THREE.Vector3();

const HIT_RADIUS = 0.04;   // unités MindAR — rayon de collision
const PROJ_SPEED = 0.50;   // unités/seconde
const PROJ_TTL   = 3.0;    // secondes avant autodestruction
const PROJ_SIZE  = 0.008;  // rayon de la sphère visuelle

export class Projectile {
  /**
   * @param {object}          opts
   * @param {THREE.Vector3}   opts.position   Position initiale (local parentGroup)
   * @param {Enemy}           opts.target      Cible initiale
   * @param {number}          opts.damage
   * @param {number}          opts.color       Hex color
   * @param {THREE.Group}     opts.parentGroup faceAnchor.group
   */
  constructor({ position, target, damage, color, parentGroup }) {
    this.target     = target;
    this.damage     = damage;
    this.parentGroup = parentGroup;
    this.ttl        = PROJ_TTL;
    this.dead       = false;

    // Direction initiale : de la tour vers la cible
    _dir.subVectors(target.mesh.position, position).normalize();
    this.velocity = _dir.clone().multiplyScalar(PROJ_SPEED);

    // Mesh : petite sphère colorée
    const geom = new THREE.SphereGeometry(PROJ_SIZE, 6, 6);
    const mat  = new THREE.MeshBasicMaterial({ color });
    this.mesh  = new THREE.Mesh(geom, mat);
    this.mesh.position.copy(position);
    parentGroup.add(this.mesh);
  }

  /**
   * @param {number}  dt       Delta-time secondes
   * @param {Enemy[]} enemies  Liste vivante des ennemis
   */
  update(dt, enemies) {
    if (this.dead) return;

    this.ttl -= dt;
    if (this.ttl <= 0) { this.dead = true; return; }

    // Homing : réoriente vers la cible si elle est encore vivante
    if (this.target?.alive) {
      _dir.subVectors(this.target.mesh.position, this.mesh.position);
      const dist = _dir.length();
      if (dist > 0.001) {
        _dir.divideScalar(dist); // normalize inline
        // Steering progressif (pas de virage instantané = moins de jitter)
        this.velocity.lerp(_dir.clone().multiplyScalar(PROJ_SPEED), 0.35);
        this.velocity.setLength(PROJ_SPEED);
      }
    }

    // Avance
    this.mesh.position.addScaledVector(this.velocity, dt);

    // Détection de collision avec tous les ennemis vivants
    for (const enemy of enemies) {
      if (!enemy.alive) continue;
      if (this.mesh.position.distanceTo(enemy.mesh.position) < HIT_RADIUS) {
        enemy.takeDamage(this.damage);
        this.dead = true;
        return;
      }
    }
  }

  dispose() {
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
