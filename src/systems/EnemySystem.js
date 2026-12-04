// ============================================================
// EnemySystem — orchestrateur des ennemis
// B.1 : spawn par vague
// B.2 : anchors MindAR pour spawn/organes — positions landmark réelles
// E.1 : ciblage des seuls organes vivants + redirection quand un organe meurt
// E.0 : cibles = organes PROJETÉS sur la surface de la tête (HeadSurface),
//       recalculées une fois par frame et partagées par tous les ennemis
// E.5 : vagues d'un niveau ; événement `waveCleared` quand tous les maux
//       de la vague sont apparus ET morts
// F.5 : les maux par défaut sont remplacés à l'apparition par les maux
//       du bestiaire marqués « en jeu » (même archétype, mêmes règles)
// F.4 : pattes et roues de tous les maux dessinées ensemble
//       (RigRenderer : une poignée d'appels de dessin quel que soit le nombre de maux)
// ============================================================

import * as THREE from 'three';
import { Enemy } from '../entities/Enemy.js';
import { RigRenderer } from '../entities/Rigs.js';
import { ARCHETYPES } from '../config/archetypes.js';
import { resolveMau, pickPlayed } from '../config/maux.js';
import { ORGAN_LIST } from '../config/organs.js';
import { BALANCE } from '../config/balance.js';

const _worldPos = new THREE.Vector3();
const _localPos = new THREE.Vector3();

export class EnemySystem extends EventTarget {
  /**
   * @param {THREE.Group}    opts.parentGroup   faceAnchor.group (parent des ennemis)
   * @param {import('../utils/HeadSurface.js').HeadSurface} opts.surface  Surface de la tête (E.0)
   * @param {object}         opts.organAnchors  { [id]: { anchor, config } }
   * @param {Array}          opts.spawnAnchors  [{ anchor, config }]
   * @param {Function}       [opts.isOrganAlive] (organId) => boolean — E.1
   * @param {boolean}        [opts.swapDefaults] F.5 : maux « en jeu » à la place des maux par défaut
   */
  /** Dégâts/seconde infligés à un organe par ennemi au contact (lu depuis balance.js) */
  static get DAMAGE_PER_SECOND() { return BALANCE.enemyDamagePerSecond; }

  constructor({ parentGroup, surface, organAnchors, spawnAnchors, isOrganAlive = () => true, camera = null, swapDefaults = true }) {
    super();
    /** F.5 / G.1 : les maux par défaut sont remplacés par les maux « en jeu » (niveaux du jeu seulement) */
    this.swapDefaults = swapDefaults;
    this.parentGroup  = parentGroup;
    this.camera       = camera;
    /** F.4 : position de la caméra dans l'espace des maux (partagée, mise à jour chaque image) */
    this.eyeLocal     = new THREE.Vector3(0, 0, 10);
    this.surface      = surface;
    this.organAnchors = organAnchors;
    this.spawnAnchors = spawnAnchors;
    this.isOrganAlive = isOrganAlive;

    /** E.0 : { [organId]: { point, normal } } — organe posé sur la surface, mis à jour chaque frame */
    this.organTargets = {};

    this.enemies      = [];
    this._spawnCursor = 0;

    // E.5 : vague en cours
    this._waveActive = false;  // vague lancée et pas encore nettoyée
    this._spawning   = false;  // des maux doivent encore apparaître
    this._waveIndex  = -1;
    this._disposed   = false;

    this._paused    = false;
    this._speedMult = 1.0;   // multiplicateur global de vitesse (0.1 – 2.0)
    this._freezeLeft  = 0;   // E.8 : Temps suspendu, secondes restantes
    this._freezeTotal = 0;

    /** (organId: string, amount: number) => void — câblé par GameManager en C.3 */
    this.onOrganDamage = null;
  }

  /** Arrête le spawn ET le mouvement (déjà stoppé côté GameManager._update). */
  pause()  { this._paused = true;  }
  /** Reprend le spawn. */
  resume() { this._paused = false; }
  /** @param {number} v  Facteur de vitesse (ex : 0.5 = moitié, 1.0 = normal, 2.0 = double) */
  setSpeedMultiplier(v) { this._speedMult = Math.max(0.05, v); }

  /**
   * E.8 : Temps suspendu. Pendant `seconds` (temps de jeu), les maux ne bougent
   * plus, ne mordent plus, et aucun nouveau mau n'apparaît. Les talismans
   * continuent de tirer. `unfrozen` part à la fin.
   */
  freeze(seconds) {
    this._freezeLeft  = Math.max(this._freezeLeft, seconds);
    this._freezeTotal = this._freezeLeft;
    for (const e of this.enemies) e.setFrozen(true);
  }
  /** Secondes de Temps suspendu restantes (0 = le temps court). */
  get freezeLeft()  { return this._freezeLeft; }
  get freezeTotal() { return this._freezeTotal; }
  get frozen()      { return this._freezeLeft > 0; }

  // -------------------------------------------------------
  // Vagues
  // -------------------------------------------------------

  /**
   * E.5 : lance une vague d'un niveau (format : src/levels/levelFormat.js).
   * `waveCleared` part quand tous ses maux sont apparus puis morts.
   * @param {{ spawner: { maux: any, count: number, delay: number, wait?: number }[] }} wave
   * @param {number} index  Position de la vague dans le niveau (0 = première)
   */
  async startWave(wave, index = 0) {
    if (this._waveActive) { console.warn('[BMAD] Vague déjà en cours'); return; }
    console.log(`[BMAD] Démarrage vague ${index + 1}`);
    this._waveActive = true;
    this._spawning   = true;
    this._waveIndex  = index;
    try   { await this._runWave(wave); }
    finally { this._spawning = false; }
    console.log(`[BMAD] Vague ${index + 1} : tous apparus (${this.enemies.length} actifs)`);
  }

  async _runWave(wave) {
    const groups = wave.spawner ?? [];
    for (let g = 0; g < groups.length; g++) {
      const group = groups[g];
      if (group.wait > 0) await this._pauseableWait(group.wait * 1000);
      // E.2 : `maux` (mau du bestiaire ou archétype) ; `type` accepté par compatibilité
      const mau = resolveMau(group.maux ?? group.type);
      const typeDef = mau && ARCHETYPES[mau.archetype];
      if (!typeDef) { console.warn('[BMAD] Mau inconnu:', group.maux ?? group.type); continue; }
      for (let i = 0; i < group.count; i++) {
        if (this._disposed) return;
        // F.5 : un mau par défaut est remplacé par un mal « en jeu » du joueur (même archétype) ;
        // G.1 : pas dans un niveau créé ou reçu, qui montre exactement les maux choisis
        this.spawn(typeDef, this.swapDefaults ? pickPlayed(mau) : mau);
        // Pas d'attente après le tout dernier mau : la vague est alors entièrement apparue
        const last = g === groups.length - 1 && i === group.count - 1;
        // Délai inter-spawn pause-aware : on n'avance pas tant que le jeu est en pause
        if (!last) await this._pauseableWait(group.delay * 1000);
      }
    }
  }

  /**
   * Attend `ms` millisecondes de temps de jeu : le décompte s'arrête en pause
   * et pendant le Temps suspendu (E.8), et suit le multiplicateur de vitesse
   * (slider 🐢/🐇). Vérifie toutes les 50 ms.
   */
  async _pauseableWait(ms) {
    let remaining = ms;
    while (remaining > 0 && !this._disposed) {
      await new Promise(r => setTimeout(r, 50));
      if (!this._paused && !this.frozen) remaining -= 50 * this._speedMult;
    }
  }

  /** E.5 : true entre le lancement d'une vague et sa fin (tous ses maux morts). */
  get waveActive() { return this._waveActive; }

  // -------------------------------------------------------
  // Spawn
  // -------------------------------------------------------

  spawn(typeDef, mau = null) {
    // E.1 : organe cible aléatoire parmi les organes VIVANTS uniquement
    const living = this._livingOrganIds();
    if (living.length === 0) return null; // plus rien à attaquer (fin de partie)
    const organId = living[Math.floor(Math.random() * living.length)];

    // Sélectionne le spawn anchor suivant (cycle)
    const spawnEntry = this.spawnAnchors[this._spawnCursor % this.spawnAnchors.length];
    this._spawnCursor++;

    // Position de spawn = world pos de l'anchor landmark → local parentGroup
    const spawnPos = this._anchorWorldToLocal(spawnEntry.anchor);

    if (!this.organTargets[organId]) this.refreshOrganTargets();
    const { getTarget, stopDistance } = this._targetFor(organId);
    const enemy = new Enemy(typeDef, spawnPos, getTarget, stopDistance, organId, this.surface, mau);
    enemy.eye = this.eyeLocal;
    this.parentGroup.add(enemy.mesh);
    this.enemies.push(enemy);
    if (this.frozen) enemy.setFrozen(true); // E.8 : apparu pile pendant le Temps suspendu
    return enemy;
  }

  /**
   * E.1 : redirige vers l'organe vivant le plus proche tous les ennemis
   * qui visaient `deadOrganId`. Appelé par GameManager quand un organe meurt.
   * @returns {number} nombre d'ennemis redirigés
   */
  retargetFrom(deadOrganId) {
    const living = this._livingOrganIds();
    if (living.length === 0) return 0;

    let count = 0;
    for (const e of this.enemies) {
      if (!e.alive || e.targetOrganId !== deadOrganId) continue;

      let bestId = null;
      let bestDist = Infinity;
      for (const id of living) {
        const d = e.groundPos.distanceTo(this._organPoint(id));
        if (d < bestDist) { bestDist = d; bestId = id; }
      }
      const { getTarget, stopDistance } = this._targetFor(bestId);
      e.setTarget(bestId, getTarget, stopDistance);
      count++;
    }
    return count;
  }

  /** IDs des organes vivants (dans l'ordre de ORGAN_LIST). */
  _livingOrganIds() {
    return ORGAN_LIST
      .map(o => o.id)
      .filter(id => this.organAnchors[id] && this.isOrganAlive(id));
  }

  /** Fonction de cible + distance d'arrêt pour viser un organe. */
  _targetFor(organId) {
    const organEntry = this.organAnchors[organId];
    return {
      // Cible dynamique : l'organe posé sur la surface (mis à jour chaque frame)
      getTarget: () => this.organTargets[organId],
      // stopDistance = damageRadius : l'ennemi s'arrête dans la zone de dégâts
      stopDistance: (organEntry.config.damageRadius ?? 0.06) * 0.8,
    };
  }

  /** Point de surface d'un organe (ou position brute du landmark en secours). */
  _organPoint(organId) {
    return this.organTargets[organId]?.point ?? this._anchorWorldToLocal(this.organAnchors[organId].anchor);
  }

  /**
   * E.0 : pose chaque organe sur la surface de la tête.
   * Les landmarks MindAR peuvent être un peu dans ou devant le HeadOccluder :
   * on prend le point de peau sur la même droite depuis le centre de la tête.
   */
  refreshOrganTargets() {
    for (const [id, { anchor }] of Object.entries(this.organAnchors)) {
      const raw = this._anchorWorldToLocal(anchor);
      const t = this.organTargets[id] ??= { point: new THREE.Vector3(), normal: new THREE.Vector3(0, 0, 1) };
      if (!this.surface?.project(raw, t)) t.point.copy(raw);
    }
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

    this.refreshOrganTargets();
    if (this.camera) {
      this.camera.getWorldPosition(this.eyeLocal);
      this.parentGroup.worldToLocal(this.eyeLocal);
    }

    // E.8 : Temps suspendu — les maux restent figés (les morts sont quand même ramassés)
    const frozen = this._freezeLeft > 0;
    if (frozen) {
      this._freezeLeft = Math.max(0, this._freezeLeft - dt);
      if (this._freezeLeft === 0) {
        for (const e of this.enemies) e.setFrozen(false);
        this.dispatchEvent(new CustomEvent('unfrozen'));
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (!e.alive) { this._collectDead(e, i); continue; }
      if (frozen) continue;
      e.updateMovement(moveDt);

      // C.3 : si l'ennemi est dans la zone de dommages d'un organe → dégâts (temps réel)
      if (this.onOrganDamage) this._checkOrganDamage(e, dt);
    }

    this._drawRigs();

    // E.5 : vague terminée = plus rien à faire apparaître et plus aucun mau en vie
    if (this._waveActive && !this._spawning && this.enemies.length === 0) {
      this._waveActive = false;
      this.dispatchEvent(new CustomEvent('waveCleared', { detail: { index: this._waveIndex } }));
    }
  }

  /** F.4 : pattes et roues en 3D de tous les maux vivants. */
  _drawRigs() {
    const list = [];
    for (const e of this.enemies) {
      if (e.alive && e.rig?.placed) list.push({ rig: e.rig, color: e.rigColor });
    }
    if (!list.length && !this._rigs) return;
    (this._rigs ??= new RigRenderer(this.parentGroup)).draw(list);
  }

  /** Vérifie si l'ennemi est à portée de dommages d'un organe vital. */
  _checkOrganDamage(enemy, dt) {
    const ePos = enemy.groundPos;
    for (const [organId, { config }] of Object.entries(this.organAnchors)) {
      if (!this.isOrganAlive(organId)) continue; // E.1 : un organe éteint ne prend plus de dégâts

      // E.0 : distance au point de peau de l'organe (même référentiel que l'ennemi)
      if (ePos.distanceTo(this._organPoint(organId)) < config.damageRadius) {
        this.onOrganDamage(organId, EnemySystem.DAMAGE_PER_SECOND * dt);
        break; // un seul organe ciblé par ennemi par frame
      }
    }
  }

  _collectDead(enemy, index) {
    this._spawnDeathEffect(enemy);
    this.dispatchEvent(new CustomEvent('enemyKilled', {
      detail: { type: enemy.type, bounty: enemy.config.bounty, enemy }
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

  /** Reconstruit le dessin de chaque mau (changement de rendu à plat / face caméra). */
  refreshVisuals() {
    for (const e of this.enemies) if (e.alive) e.rebuildVisual();
  }

  get aliveCount() { return this.enemies.length; }

  dispose() {
    this._disposed = true;   // arrête la boucle d'apparition en cours
    for (const e of this.enemies) e.dispose();
    this.enemies = [];
    this._rigs?.dispose();
    this._rigs = null;
    this._spawnCursor = 0;
    this._waveActive = false;
  }
}

