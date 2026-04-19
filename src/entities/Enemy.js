// ============================================================
// Enemy — entité représentant un ennemi en jeu
//
// Story B.1 : HP, dispose, takeDamage, mesh primitif
// Story B.2 : movement — steering vers organe cible + surface clamping
// ============================================================

import * as THREE from 'three';
import { clampToSurface, orientToSurface } from '../utils/SurfaceCrawler.js';

const _toTarget  = new THREE.Vector3();
const _newPos    = new THREE.Vector3();

export class Enemy {
  /**
   * @param {object} typeDef     Entrée de ENEMY_TYPES
   * @param {THREE.Vector3} position  Position de spawn (local face anchor)
   * @param {object} targetOrgan      Organe cible (entrée de ORGANS)
   */
  constructor(typeDef, position, getTargetPos, stopDistance = 0.06) {
    this.type         = typeDef.id;
    this.config       = typeDef;
    this.maxHp        = typeDef.hp;
    this.hp           = typeDef.hp;
    this.speed        = typeDef.speed;
    this.alive        = true;
    this.getTargetPos = getTargetPos; // fn() → Vector3 position courante de l'organe cible
    // Distance à laquelle l'ennemi s'arrête près de l'organe.
    // = damageRadius de l'organe, pour éviter d'essayer de traverser le headOccluder.
    this.stopDistance = stopDistance;

    // FLYER — spirale d'approche progressive
    // Les valeurs de base viennent de balance.js (via typeDef), avec une variation aléatoire.
    const baseRadius     = typeDef.orbitStartRadius ?? 0.22;
    const baseSpiralRate = typeDef.spiralRate        ?? 0.006;
    this._orbitStartRadius = baseRadius     + Math.random() * 0.06;
    this._spiralRate       = baseSpiralRate + Math.random() * 0.003;
    this._orbitRadius      = this._orbitStartRadius;
    this._orbitAngle       = Math.random() * Math.PI * 2;
    this._orbitSpeedBase   = (Math.PI * 2) / (6 + Math.random() * 3); // 1 tour en 6–9 s

    this.mesh = Enemy._buildMesh(typeDef);
    this.mesh.position.copy(position);
    this.mesh.userData.enemy = this;

    // Flag pour savoir si cet ennemi est déjà "collé" à la surface
    this._onSurface = false;
  }

  /** Reçoit des dégâts. Marque comme mort si HP tombe à 0. */
  takeDamage(amount) {
    if (!this.alive) return;
    this.hp -= amount;
    this._flashHit();
    if (this.hp <= 0) { this.hp = 0; this.alive = false; }
  }

  /** Flash blanc sur le mesh au moment de l'impact — effet juice. */
  _flashHit() {
    const mat = this.mesh?.material;
    if (!mat) return;
    mat.emissive.setHex(0xffffff);
    mat.emissiveIntensity = 1.4;
    clearTimeout(this._hitFlashTimer);
    this._hitFlashTimer = setTimeout(() => {
      if (this.mesh && mat) {
        mat.emissive.setHex(this.config.color);
        mat.emissiveIntensity = 0.25;
      }
    }, 85);
  }

  /**
   * Update du mouvement (appelé par EnemySystem chaque frame).
   *
   * CRAWLER / TANK : rampe sur la surface vers l'organe cible.
   * FLYER :          orbite autour de l'organe cible dans les airs.
   *
   * @param {number} dt             Delta-time (secondes)
   * @param {THREE.Object3D} headOccluder
   * @param {THREE.Object3D} parentGroup  faceAnchor.group
   */
  updateMovement(dt, headOccluder, parentGroup) {
    if (!this.alive || !this.getTargetPos) return;

    const targetPos = this.getTargetPos();

    if (this.type === 'FLYER') {
      this._updateFlyer(dt, targetPos, parentGroup);
    } else {
      this._updateCrawler(dt, targetPos, headOccluder, parentGroup);
    }
  }

  // -------------------------------------------------------
  // Déplacement CRAWLER / TANK : steering + surface clamping
  // -------------------------------------------------------
  _updateCrawler(dt, targetPos, headOccluder, parentGroup) {
    const currentPos = this.mesh.position;

    // 1) Calcule la direction vers la cible
    _toTarget.subVectors(targetPos, currentPos);
    const distToTarget = _toTarget.length();

    // Si on est dans la zone de l'organe → on reste (dégâts gérés en C.3)
    // On utilise stopDistance (= damageRadius) pour s'arrêter AVANT de tenter
    // de traverser le headOccluder (les landmarks internes sont légèrement en profondeur)
    if (distToTarget < this.stopDistance) return;

    _toTarget.normalize();

    // 2) Avance dans cette direction — speed est en unités/seconde, dt en secondes
    _newPos.copy(currentPos).addScaledVector(_toTarget, this.speed * dt);

    // 3) Colle à la surface via raycast — offset = demi-taille du mesh
    const hit = clampToSurface(_newPos, headOccluder, parentGroup, this.config.surfaceOffset);
    if (hit) {
      this.mesh.position.copy(hit.pos);
      orientToSurface(this.mesh, hit.normal);
      this._onSurface = true;
    } else {
      // Pas de hit (ennemi encore hors du mesh) : on avance quand même
      // pour qu'il s'approche jusqu'à toucher la surface
      this.mesh.position.copy(_newPos);
      this._onSurface = false;
    }
  }

  // -------------------------------------------------------
  // Déplacement FLYER : spirale d'approche
  // -------------------------------------------------------
  _updateFlyer(dt, targetPos, parentGroup) {
    // 1) Resserrement progressif du rayon (la spirale)
    this._orbitRadius = Math.max(0, this._orbitRadius - this._spiralRate * dt);

    // 2) Vitesse angulaire augmente quand le rayon diminue (effet tourbillon)
    //    Plafonné à 4× la vitesse de base pour éviter le vrillage excessif.
    const speedMult = Math.min(4, this._orbitStartRadius / Math.max(this._orbitRadius, 0.015));
    this._orbitAngle += this._orbitSpeedBase * speedMult * dt;

    // 3) Une fois au cœur, le FLYER se colle sur l'organe (dégâts en continu via C.3)
    if (this._orbitRadius < 0.005) {
      this.mesh.position.lerp(
        new THREE.Vector3(targetPos.x, targetPos.y, targetPos.z), 0.12
      );
      return;
    }

    // 4) Position orbitale : ellipse XZ + légère oscillation verticale
    const x = targetPos.x + Math.cos(this._orbitAngle) * this._orbitRadius;
    const z = targetPos.z + Math.sin(this._orbitAngle) * this._orbitRadius * 0.6;
    // L'oscillation verticale se réduit aussi à mesure que la spirale se resserre
    const yOsc = Math.sin(this._orbitAngle * 1.3) * Math.min(0.06, this._orbitRadius * 0.3);
    const y = targetPos.y + yOsc;

    this.mesh.position.lerp(new THREE.Vector3(x, y, z), 0.08);

    // 5) Toujours orienté vers l'organe cible (regard menaçant)
    this.mesh.lookAt(parentGroup.localToWorld(targetPos.clone()));
  }

  /** Libère la mémoire GPU. */
  dispose() {
    if (this.mesh.parent) this.mesh.parent.remove(this.mesh);
    this.mesh.geometry?.dispose();
    const mat = this.mesh.material;
    if (Array.isArray(mat)) mat.forEach(m => m.dispose());
    else mat?.dispose();
    this.mesh.userData.enemy = null;
  }

  static _buildMesh(typeDef) {
    let geometry;
    if (typeDef.geometry.kind === 'box') {
      geometry = new THREE.BoxGeometry(...typeDef.geometry.size);
    } else {
      geometry = new THREE.SphereGeometry(typeDef.geometry.radius, 12, 12);
    }
    const material = new THREE.MeshStandardMaterial({
      color: typeDef.color,
      emissive: typeDef.color,
      emissiveIntensity: 0.25,
      metalness: 0.1,
      roughness: 0.6,
    });
    return new THREE.Mesh(geometry, material);
  }
}
