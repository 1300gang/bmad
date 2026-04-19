// ============================================================
// GameManager — orchestrateur principal du jeu
//
// Story A.1 : MindAR + scène + cube de test
// Story A.2 : HeadOccluder invisible + calibration debug
// Story B.1 : EnemySystem + vague auto-spawn
// Story B.2 : Anchors MindAR par landmark pour organes + spawn points
// Story C.1 : TowerSystem + EconomySystem + placement UI
// ============================================================

import * as THREE from 'three';
import { MindARThree } from 'mindar-face-three';
import { AssetLoader } from './AssetLoader.js';
import { EnemySystem } from '../systems/EnemySystem.js';
import { TowerSystem } from '../systems/TowerSystem.js';
import { EconomySystem } from '../systems/EconomySystem.js';
import { TEST_WAVE } from '../config/waves.js';
import { ORGAN_LIST } from '../config/organs.js';
import { BORDER_SPAWN_POINTS } from '../config/enemyTypes.js';
import { TOWER_SLOTS } from '../config/towerSlots.js';
import { TOWER_TYPES } from '../config/towerTypes.js';
import { AudioSystem } from '../systems/AudioSystem.js';
import { BALANCE } from '../config/balance.js';

export class GameManager {
  constructor({ container, onStatus = () => {}, debug = false } = {}) {
    this.container = container;
    this.onStatus  = onStatus;

    this.mindarThree   = null;
    this.scene = null;
    this.camera = null;
    this.renderer = null;

    this.faceAnchor = null;       // ancre principale (nez, idx 1) — parent des ennemis
    this.testCube   = null;
    this.headOccluder = null;

    // Anchors landmark (one per organ / spawn point / tower slot)
    this.organAnchors    = {};    // { [organId]: { anchor, config, marker } }
    this.spawnAnchors    = [];    // [{ anchor, config, marker }]
    this.towerSlotAnchors = [];   // [{ anchor, config, marker }]

    // Debug markers A.2 (kept for legacy alignment check)
    this.testMarkers = [];

    this.enemySystem  = null;
    this.towerSystem  = null;
    this.economySystem = null;

    this.assets    = new AssetLoader();
    this.debug     = debug;
    this._running  = false;
    this._lastTime = 0;

    // --- Callbacks UI (définis depuis main.js) ---
    /** (gold: number) => void */
    this.onGoldChange = null;
    /** ({ active: boolean, type?: object }) => void */
    this.onPlacementModeChange = null;
    /** ({ reason: string }) => void */
    this.onPlacementFailed = null;
    /** (organs: object) => void — appelé ~10×/s pendant les dégâts */
    this.onOrganHealthChange = null;
    /** () => void — appelé une fois quand un organe est détruit */
    this.onGameOver = null;

    this._gameOver = false;
    this._paused   = false;
    this._lastHealthUpdate = 0;
    this._lastOrganToast   = {};  // throttle toast par organe

    /** Notification toast : (text, type) => void */
    this.onToast = null;
    /** Feedback immédiat sur coup d'organe (non throttlé) : (organId: string) => void */
    this.onOrganHit = null;

    this.audio = new AudioSystem();
    this.waveNumber = 1;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'd' || e.key === 'D') this.toggleDebug();
    });
  }

  async init() {
    // 1) MindARThree
    this.mindarThree = new MindARThree({ container: this.container });
    const { renderer, scene, camera } = this.mindarThree;
    this.renderer = renderer;
    this.scene    = scene;
    this.camera   = camera;

    // 2) Éclairage
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const dir = new THREE.DirectionalLight(0xffffff, 0.6);
    dir.position.set(0.5, 1, 1);
    this.scene.add(dir);

    // 3) Ancre principale nez (idx 1) — parent de tout ce qui suit le visage
    this.faceAnchor = this.mindarThree.addAnchor(1);

    // 4) HeadOccluder — calibration figée
    this.onStatus('chargement…');
    this.headOccluder = await this.assets.loadHeadOccluder({ debug: this.debug });
    this.headOccluder.scale.setScalar(0.075);
    this.headOccluder.position.set(0, 0.000, 0.020);
    this.faceAnchor.group.add(this.headOccluder);

    // 5) Cube de test A.1 supprimé — plus nécessaire

    // 6) Anchors organes — un anchor MindAR par landmark de visage
    //    Chaque anchor.group suit automatiquement le landmark en temps réel.
    this._initOrganAnchors();

    // 7) Anchors spawn points — même principe pour les bords du crâne
    this._initSpawnAnchors();

    // 8) Anchors tower slots — landmark pour chaque emplacement de tour
    this._initTowerSlotAnchors();

    // 9) Marqueurs debug A.2 (front/joues/menton sur faceAnchor)
    this._addTestMarkers();

    // 10) EconomySystem + init HP organes depuis ORGAN_LIST
    this.economySystem = new EconomySystem({ startingGold: BALANCE.startingGold });
    for (const organ of ORGAN_LIST) {
      this.economySystem.organs[organ.id] = { hp: organ.hp, maxHp: organ.maxHp };
    }

    // 11) EnemySystem
    this.enemySystem = new EnemySystem({
      parentGroup:   this.faceAnchor.group,
      headOccluder:  this.headOccluder,
      organAnchors:  this.organAnchors,
      spawnAnchors:  this.spawnAnchors,
    });

    this.enemySystem.addEventListener('enemyKilled', (e) => {
      const { type, bounty } = e.detail;
      this.economySystem.reward(bounty);
      this.onGoldChange?.(this.economySystem.gold);
      this.audio.playEnemyDeath();
      this.onToast?.(`+${bounty}g ennemi éliminé`, 'gold');
    });

    // C.3 : dégâts organes → UI + sons + game over
    this.enemySystem.onOrganDamage = (organId, amount) => {
      if (this._gameOver) return;
      const justDied = this.economySystem.damageOrgan(organId, amount);

      // Feedback visuel immédiat — non throttlé (flash barre + icône + écran)
      this.onOrganHit?.(organId);

      // Throttle mise à jour UI santé (~10×/s)
      const now = performance.now();
      if (now - this._lastHealthUpdate > 100) {
        this._lastHealthUpdate = now;
        this.onOrganHealthChange?.(this.economySystem.organs);
      }

      // Toast + son d'alerte (max 1× par organe par 3 s)
      if (!this._lastOrganToast[organId] || now - this._lastOrganToast[organId] > 3000) {
        this._lastOrganToast[organId] = now;
        const organ = ORGAN_LIST.find(o => o.id === organId);
        this.onToast?.(`⚠ ${organ?.label ?? organId} touché !`, 'warn');
        this.audio.playOrganHit();
      }

      if (justDied) this._triggerGameOver(organId);
    };

    // 12) TowerSystem
    this.towerSystem = new TowerSystem({
      parentGroup:  this.faceAnchor.group,
      headOccluder: this.headOccluder,
      camera:       this.camera,
    });
    this.towerSystem.initSlots(this.towerSlotAnchors);
    // C.2 : donne accès aux ennemis pour ciblage + tir
    this.towerSystem.setEnemySystem(this.enemySystem);

    // D.3 : sons de tir selon le type de tour
    this.towerSystem.onTowerFired = (typeId) => {
      if      (typeId === 'LASER')   this.audio.playLaser();
      else if (typeId === 'MISSILE') this.audio.playMissile();
      else if (typeId === 'TESLA')   this.audio.playTesla();
    };

    this.towerSystem.addEventListener('towerPlaced', (e) => {
      this.audio.playTowerPlaced();
      this.onToast?.('Tour placée ! ✓', 'success');
    });

    this.towerSystem.addEventListener('placementFailed', (e) => {
      if (e.detail.reason === 'not_enough_gold') {
        this.audio.playUIClick();
        this.onToast?.('Or insuffisant !', 'error');
      }
    });

    this.towerSystem.addEventListener('placementModeChanged', (e) => {
      if (e.detail.active) {
        // En mode placement : allume uniquement les slots LIBRES (points bleus sur le visage)
        for (const slot of this.towerSystem.slots) {
          slot.marker.visible = !slot.occupied;
        }
      } else {
        // Hors placement : visibilité selon mode debug seulement
        for (const { marker } of this.towerSlotAnchors) {
          marker.visible = this.debug;
        }
      }
      this.onPlacementModeChange?.(e.detail);
    });
    this.towerSystem.addEventListener('placementFailed', (e) => {
      this.onPlacementFailed?.(e.detail);
    });
    this.towerSystem.addEventListener('towerPlaced', () => {
      this.onGoldChange?.(this.economySystem.gold);
    });

    this.onStatus('prêt');
  }

  _initOrganAnchors() {
    const geom = new THREE.SphereGeometry(0.04, 16, 16);
    const mat  = new THREE.MeshBasicMaterial({
      color: 0x00ff00, transparent: true, opacity: 0.5,
    });
    for (const organ of ORGAN_LIST) {
      const anchor = this.mindarThree.addAnchor(organ.landmarkIndex);
      const marker = new THREE.Mesh(geom, mat.clone());
      marker.visible = this.debug;
      anchor.group.add(marker);
      this.organAnchors[organ.id] = { anchor, config: organ, marker };
    }
  }

  _initSpawnAnchors() {
    const geom = new THREE.BoxGeometry(0.03, 0.03, 0.03);
    const mat  = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
    for (const spawnDef of BORDER_SPAWN_POINTS) {
      const anchor = this.mindarThree.addAnchor(spawnDef.landmarkIndex);
      const marker = new THREE.Mesh(geom, mat.clone());
      marker.visible = this.debug;
      anchor.group.add(marker);
      this.spawnAnchors.push({ anchor, config: spawnDef, marker });
    }
  }

  _initTowerSlotAnchors() {
    const geom = new THREE.SphereGeometry(0.012, 8, 8);
    const mat  = new THREE.MeshBasicMaterial({
      color: 0x4488ff, transparent: true, opacity: 0.7,
    });
    for (const slotDef of TOWER_SLOTS) {
      const anchor = this.mindarThree.addAnchor(slotDef.landmarkIndex);
      const marker = new THREE.Mesh(geom, mat.clone());
      marker.visible = this.debug;
      anchor.group.add(marker);
      this.towerSlotAnchors.push({ anchor, config: slotDef, marker });
    }
  }

  async start() {
    if (!this.mindarThree) throw new Error('init() requis avant start()');
    this.onStatus('demande caméra…');
    await this.mindarThree.start();

    this._running  = true;
    this._lastTime = performance.now();
    this.onStatus('tracking actif');

    this.renderer.setAnimationLoop((t) => this._update(t));

    // Auto-spawn 3s après start (laisse le temps à MindAR de détecter le visage)
    setTimeout(() => {
      if (this._running) this.enemySystem.startWave(TEST_WAVE);
    }, 3000);
  }

  _update(time) {
    if (!this._running) return;
    const dt = Math.min((time - this._lastTime) / 1000, 0.1);
    this._lastTime = time;

    // Pause la logique de jeu (game over ou pause joueur)
    if (!this._gameOver && !this._paused) {
      this.enemySystem?.update(dt);
      this.towerSystem?.update(dt);
    }
    this.renderer.render(this.scene, this.camera);
  }

  // ----------------------------------------------------------------
  // Debug
  // ----------------------------------------------------------------

  async toggleDebug() {
    this.debug = !this.debug;
    console.log('[BMAD] debug =', this.debug);

    // Reload headOccluder material (invisible ↔ wireframe)
    if (this.faceAnchor && this.headOccluder) {
      this.faceAnchor.group.remove(this.headOccluder);
      this.headOccluder.traverse(c => c.geometry?.dispose?.());
      this.headOccluder = await this.assets.loadHeadOccluder({ debug: this.debug });
      this.headOccluder.scale.setScalar(0.075);
      this.headOccluder.position.set(0, 0.000, 0.020);
      this.faceAnchor.group.add(this.headOccluder);
      if (this.enemySystem)  this.enemySystem.headOccluder  = this.headOccluder;
      if (this.towerSystem)  this.towerSystem.headOccluder  = this.headOccluder;
    }

    for (const m of this.testMarkers) m.visible = this.debug;
    for (const { marker } of Object.values(this.organAnchors)) marker.visible = this.debug;
    for (const { marker } of this.spawnAnchors) marker.visible = this.debug;
    for (const { marker } of this.towerSlotAnchors) marker.visible = this.debug;
  }

  _addTestMarkers() {
    const positions = [
      { name: 'front',       pos: [0,     0.25,  0.05] },
      { name: 'joue gauche', pos: [-0.15, 0,     0.05] },
      { name: 'joue droite', pos: [ 0.15, 0,     0.05] },
      { name: 'menton',      pos: [0,    -0.20,  0.05] },
    ];
    const geom = new THREE.SphereGeometry(0.015, 12, 12);
    for (const { name, pos } of positions) {
      const mesh = new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ color: 0xff3366 }));
      mesh.position.set(...pos);
      mesh.userData.label = name;
      mesh.visible = this.debug;
      this.faceAnchor.group.add(mesh);
      this.testMarkers.push(mesh);
    }
  }

  // ----------------------------------------------------------------
  // API publique calibration HeadOccluder
  // ----------------------------------------------------------------

  setHeadScale(s)    { if (this.headOccluder) this.headOccluder.scale.setScalar(s); }
  setHeadOffset(y,z) { if (this.headOccluder) this.headOccluder.position.set(0, y, z); }
  getHeadCalibration() {
    if (!this.headOccluder) return null;
    return { scale: this.headOccluder.scale.x, offsetY: this.headOccluder.position.y, offsetZ: this.headOccluder.position.z };
  }

  // ----------------------------------------------------------------
  // API publique Tower Placement (C.1)
  // ----------------------------------------------------------------

  /** Pause / reprise du jeu */
  pause() {
    this._paused = true;
    this.enemySystem?.pause();   // stoppe aussi le spawn inter-ennemis
    this.onToast?.('⏸ Pause', 'info');
  }
  resume() {
    this._paused = false;
    this.enemySystem?.resume();
    this._lastTime = performance.now(); // évite un pic de dt
    this.onToast?.('▶ Reprise', 'info');
  }
  get paused() { return this._paused; }

  /** Ajuste la vitesse globale des ennemis (mouvement + spawn). */
  setEnemySpeed(mult) { this.enemySystem?.setSpeedMultiplier(mult); }

  /** Appelé quand le joueur sélectionne un type de tour dans la barre */
  enterTowerPlacement(towerTypeId) {
    const typeDef = TOWER_TYPES[towerTypeId];
    if (!typeDef) return;
    if ((this.economySystem?.gold ?? 0) < typeDef.cost) {
      this.audio.playUIClick();
      this.onToast?.('Or insuffisant !', 'error');
      this.onPlacementFailed?.({ reason: 'not_enough_gold' });
      return;
    }
    this.audio.playUIClick();
    this.towerSystem?.enterPlacementMode(towerTypeId, typeDef);
  }

  /** Appelé par le bouton "Annuler" */
  cancelTowerPlacement() {
    this.towerSystem?.exitPlacementMode();
  }

  /** Appelé par le bouton "Placer ✓" */
  confirmTowerPlacement() {
    this.towerSystem?.confirmPlacement((cost) => {
      const ok = this.economySystem?.spend(cost) ?? false;
      return ok;
    });
  }

  /** Appelé sur pointerdown sur l'AR container (quand en placement mode) */
  handlePlacementTap(clientX, clientY) {
    this.towerSystem?.handleTap(clientX, clientY);
  }

  /** Retourne true si le joueur peut se payer le type donné */
  canAfford(towerTypeId) {
    const typeDef = TOWER_TYPES[towerTypeId];
    return typeDef && (this.economySystem?.gold ?? 0) >= typeDef.cost;
  }

  /** Or courant */
  getGold() { return this.economySystem?.gold ?? 0; }

  /** État des organes (pour init UI) */
  getOrgans() { return this.economySystem?.organs ?? {}; }

  _triggerGameOver(deadOrganId) {
    if (this._gameOver) return;
    this._gameOver = true;
    const label = this.organAnchors[deadOrganId]?.config?.label ?? deadOrganId;
    console.log(`[BMAD] GAME OVER — ${label} détruit`);
    this.onOrganHealthChange?.(this.economySystem.organs);
    this.audio.playGameOver();
    this.onGameOver?.(label);
  }

  // ----------------------------------------------------------------
  // API positionnement debug (panneau XYZ) — les markers landmark
  // ne sont plus en espace local de faceAnchor mais dans leurs propres
  // anchor groups, donc on ne les expose plus via getDebugPoints().
  // Le panneau de calibrage HeadOccluder reste actif.
  // ----------------------------------------------------------------

  getDebugPoints()              { return []; }
  setDebugPointPos()            {}
  exportDebugPositions()        { return {}; }

  // ----------------------------------------------------------------
  // Stop
  // ----------------------------------------------------------------

  async stop() {
    this._running = false;
    this.renderer?.setAnimationLoop(null);
    this.enemySystem?.dispose();
    this.towerSystem?.dispose();
    if (this.mindarThree) await this.mindarThree.stop();
    this.onStatus('arrêté');
  }
}
