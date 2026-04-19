// ============================================================
// EnemySystem — orchestrateur des ennemis
// B.1 : spawn par vague
// B.2 : anchors MindAR pour spawn/organes — positions landmark réelles
// ============================================================

import * as THREE from 'three';
import { Enemy } from '../entities/Enemy.js';
import { ENEMY_TYPES } from '../config/enemyTypes.js';
import { ORGAN_LIST } from '../config/organs.js';
import { BALANCE } from '../config/balance.js';

const _worldPos = new THREE.Vector3();
const _localPos = new THREE.Vector3();

export class EnemySystem extends EventTarget {
  /**
   * @param {THREE.Group}    opts.parentGroup   faceAnchor.group (parent des ennemis)
   * @param {THREE.Object3D} opts.headOccluder  Mesh tête pour surface clamping
   * @param {object}         opts.organAnchors  { [id]: { anchor, config } }
   * @param {Array}          opts.spawnAnchors  [{ anchor, config }]
   */
  /** Dégâts/seconde infligés à un organe par ennemi au contact (lu depuis balance.js) */
  static get DAMAGE_PER_SECOND() { return BALANCE.enemyDamagePerSecond; }

  constructor({ parentGroup, headOccluder, organAnchors, spawnAnchors }) {
    super();
    this.parentGroup  = parentGroup;
    this.headOccluder = headOccluder;
    this.organAnchors = organAnchors;
    this.spawnAnchors = spawnAnchors;

    this.enemies      = [];
    this._spawnCursor = 0;
    this._activeWaveTask = null;

    this._paused    = false;
    this._speedMult = 1.0;   // multiplicateur global de vitesse (0.1 – 2.0)

    /** (organId: string, amount: number) => void — câblé par GameManager en C.3 */
    this.onOrganDamage = null;
  }

  /** Arrête le spawn ET le mouvement (déjà stoppé côté GameManager._update). */
  pause()  { this._paused = true;  }
  /** Reprend le spawn. */
  resume() { this._paused = false; }
  /** @param {number} v  Facteur de vitesse (ex : 0.5 = moitié, 1.0 = normal, 2.0 = double) */
  setSpeedMultiplier(v) { this._speedMult = Math.max(0.05, v); }

  // -------------------------------------------------------
  // Vagues
  // -------------------------------------------------------

  async startWave(waveConfig) {
    if (this._activeWaveTask) { console.warn('[BMAD] Vague déjà en cours'); return; }
    console.log(`[BMAD] Démarrage vague #${waveConfig.waveId}`);
    this._activeWaveTask = this._runWave(waveConfig);
    try   { await this._activeWaveTask; }
    finally { this._activeWaveTask = null; }
  }

  async _runWave(waveConfig) {
    for (const group of waveConfig.spawner) {
      const typeDef = ENEMY_TYPES[group.type];
      if (!typeDef) { console.warn('[BMAD] Type inconnu:', group.type); continue; }
      for (let i = 0; i < group.count; i++) {
        this.spawn(typeDef);
        // Délai inter-spawn pause-aware : on n'avance pas tant que le jeu est en pause
        await this._pauseableWait(group.delay * 1000);
      }
    }
    console.log(`[BMAD] Vague #${waveConfig.waveId} : tous spawnés (${this.enemies.length} actifs)`);
  }

  /**
   * Attend `ms` millisecondes en suspendant le décompte si le jeu est en pause.
   * Vérifie l'état de pause toutes les 50 ms.
   */
  async _pauseableWait(ms) {
    let remaining = ms;
    while (remaining > 0) {
      await new Promise(r => setTimeout(r, 50));
      if (!this._paused) remaining -= 50;
    }
  }

  // -------------------------------------------------------
  // Spawn
  // -------------------------------------------------------

  spawn(typeDef) {
    // Sélectionne le spawn anchor suivant (cycle)
    const spawnEntry = this.spawnAnchors[this._spawnCursor % this.spawnAnchors.length];
    this._spawnCursor++;

    // Organe cible aléatoire
    const organId     = ORGAN_LIST[Math.floor(Math.random() * ORGAN_LIST.length)].id;
    const organEntry  = this.organAnchors[organId];

    // Position de spawn = world pos de l'anchor landmark → local parentGroup
    const spawnPos = this._anchorWorldToLocal(spawnEntry.anchor);

    // Fonction dynamique : retourne la position courante de l'organe en local parentGroup
    // (appelée à chaque frame par Enemy.updateMovement — toujours à jour)
    const getTargetPos = () => this._anchorWorldToLocal(organEntry.anchor);

    // stopDistance = damageRadius de l'organe : l'ennemi s'arrête AVANT d'atteindre
    // la surface de l'organe (landmark légèrement en profondeur du headOccluder)
    const stopDistance = organEntry.config.damageRadius ?? 0.06;

    const enemy = new Enemy(typeDef, spawnPos, getTargetPos, stopDistance);
    this.parentGroup.add(enemy.mesh);
    this.enemies.push(enemy);
    return enemy;
  }

  /** Convertit la world position d'un anchor en espace local de parentGroup. */
  _anchorWorldToLocal(anchor) {
    anchor.group.getWorldPosition(_worldPos);
    _localPos.copy(_worldPos);
    this.parentGroup.worldToLocal(_localPos);
    return _localPos.clone();
  }

  // -------------------------------------------------------
  // Update
  // -------------------------------------------------------

  update(dt) {
    // dt de mouvement scalé par le multiplicateur — les dégâts restent en temps réel
    const moveDt = dt * this._speedMult;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) { this._collectDead(e, i); continue; }
      e.updateMovement(moveDt, this.headOccluder, this.parentGroup);

      // C.3 : si l'ennemi est dans la zone de dommages d'un organe → dégâts (temps réel)
      if (this.onOrganDamage) this._checkOrganDamage(e, dt);
    }
  }

  /** Vérifie si l'ennemi est à portée de dommages d'un organe vital. */
  _checkOrganDamage(enemy, dt) {
    const ePos = enemy.mesh.position;
    for (const [organId, { anchor, config }] of Object.entries(this.organAnchors)) {
      // Organe en espace local (même référentiel que l'ennemi)
      anchor.group.getWorldPosition(_worldPos);
      _localPos.copy(_worldPos);
      this.parentGroup.worldToLocal(_localPos);

      if (ePos.distanceTo(_localPos) < config.damageRadius) {
        this.onOrganDamage(organId, EnemySystem.DAMAGE_PER_SECOND * dt);
        break; // un seul organe ciblé par ennemi par frame
      }
    }
  }

  _collectDead(enemy, index) {
    this._spawnDeathEffect(enemy);
    this.dispatchEvent(new CustomEvent('enemyKilled', {
      detail: { type: enemy.type, bounty: enemy.config.bounty }
    }));
    enemy.dispose();
    this.enemies.splice(index, 1);
  }

  /**
   * Effet de mort 3D : sphère fil de fer qui s'expand + flash central blanc.
   * Animé via requestAnimationFrame (indépendant du game loop, tourne même en pause).
   */
  _spawnDeathEffect(enemy) {
    const pos   = enemy.mesh.position.clone();
    const color = enemy.config.color;

    // --- Onde de choc : sphère basse-poly en wireframe qui grossit ---
    const waveGeo = new THREE.SphereGeometry(0.022, 6, 4);
    const waveMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.65,
      wireframe: true, depthWrite: false,
    });
    const wave = new THREE.Mesh(waveGeo, waveMat);
    wave.position.copy(pos);
    this.parentGroup.add(wave);

    // --- Flash central : sphère pleine blanche qui s'évanouit vite ---
    const flashGeo = new THREE.SphereGeometry(0.026, 8, 6);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.9,
      depthWrite: false,
    });
    const flash = new THREE.Mesh(flashGeo, flashMat);
    flash.position.copy(pos);
    this.parentGroup.add(flash);

    const DURATION   = 380;  // ms — durée totale de l'onde
    const FLASH_DUR  = 100;  // ms — durée du flash blanc
    const startTime  = performance.now();

    const animate = () => {
      const elapsed = performance.now() - startTime;
      const t = Math.min(1, elapsed / DURATION);

      // Onde : grossit + s'estompe
      wave.scale.setScalar(1 + t * 7);
      waveMat.opacity = 0.65 * (1 - t);

      // Flash : s'évanouit rapidement
      const tf = Math.min(1, elapsed / FLASH_DUR);
      flashMat.opacity = 0.9 * (1 - tf);

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        // Nettoyage mémoire GPU
        this.parentGroup.remove(wave);
        this.parentGroup.remove(flash);
        waveGeo.dispose(); waveMat.dispose();
        flashGeo.dispose(); flashMat.dispose();
      }
    };
    requestAnimationFrame(animate);
  }

  get aliveCount() { return this.enemies.length; }

  dispose() {
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    this._spawnCursor = 0;
  }
}

