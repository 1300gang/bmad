// ============================================================
// GameManager — orchestrateur principal du jeu
//
// Story A.1 : MindAR + scène + cube de test
// Story A.2 : HeadOccluder invisible + calibration debug
// Story B.1 : EnemySystem + vague auto-spawn
// Story B.2 : Anchors MindAR par landmark pour organes + spawn points
// Story C.1 : TowerSystem + EconomySystem + placement UI
// Story E.1 : la partie continue jusqu'au dernier organe
// Story E.0 : HeadSurface (surface de la tête en local) + debug des routes
// Story E.2 : maux dessinés (archétypes + dessins préchargés)
// Story E.3 : talismans (attaquer / ralentir / repousser / protéger),
//             TowerSystem → TalismanSystem, boucliers d'organes
// Story E.4 : malus des organes (OrganFxSystem) : vision abîmée par œil,
//             nuage de bouche, écoulement du nez
// ============================================================

import * as THREE from 'three';
import { MindARThree } from 'mindar-face-three';
import { AssetLoader } from './AssetLoader.js';
import { EnemySystem } from '../systems/EnemySystem.js';
import { TalismanSystem } from '../systems/TalismanSystem.js';
import { OrganFxSystem } from '../systems/OrganFxSystem.js';
import { EconomySystem } from '../systems/EconomySystem.js';
import { TEST_WAVE } from '../config/waves.js';
import { ORGAN_LIST } from '../config/organs.js';
import { BORDER_SPAWN_POINTS } from '../config/enemyTypes.js';
import { TOWER_SLOTS } from '../config/towerSlots.js';
import { TALISMANS } from '../config/talismans.js';
import { AudioSystem } from '../systems/AudioSystem.js';
import { BALANCE } from '../config/balance.js';
import { HeadSurface } from '../utils/HeadSurface.js';
import { ARCHETYPE_LIST, DRAWING_STYLE } from '../config/archetypes.js';
import { preloadSprites } from './SpriteLibrary.js';
import { DebugRoutes } from './DebugRoutes.js';
import {
  initDebugLandmarks,
  updateDebugLandmarks,
  initDebugOverlay2D,
  updateDebugOverlay2D,
  toggleLandmarkLabels,
} from './debug-landmarks.js';

/** Clé localStorage du rendu des maux rampants (face caméra / à plat). */
const DRAWING_STYLE_KEY = 'ftd.drawingStyle';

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
    this.fxAnchors        = new Map(); // E.4 : landmark → anchor (malus des organes)

    // Debug markers A.2 (kept for legacy alignment check)
    this.testMarkers = [];

    // Landmark debug
    this.landmarkDebug = false;

    this.enemySystem    = null;
    this.talismanSystem = null;
    this.economySystem  = null;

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
    /** (deadLabels: string[]) => void — appelé une fois quand TOUS les organes sont détruits (E.1) */
    this.onGameOver = null;

    this._gameOver = false;
    this._paused   = false;
    this._lastHealthUpdate = 0;
    this._lastOrganToast   = {};  // throttle toast par organe

    // E.1 : organes détruits, dans l'ordre de destruction
    this._deadOrganIds = new Set();

    /** Notification toast : (text, type) => void */
    this.onToast = null;
    /** Feedback immédiat sur coup d'organe (non throttlé) : (organId: string) => void */
    this.onOrganHit = null;

    this.audio = new AudioSystem();
    this.waveNumber = 1;

    window.addEventListener('keydown', (e) => {
      if (e.key === 'd' || e.key === 'D') this.toggleDebug();
      if (e.key === 'h' || e.key === 'H') this.toggleLandmarkDebug();
      if (e.key === 'r' || e.key === 'R') this.toggleRouteDebug();
      if (e.key === 'b' || e.key === 'B') this.toggleDrawingStyle();
    });

    // Rendu des maux rampants mémorisé d'une partie à l'autre (face caméra par défaut)
    try {
      const saved = localStorage.getItem(DRAWING_STYLE_KEY);
      if (saved === 'flat' || saved === 'billboard') DRAWING_STYLE.crawlers = saved;
    } catch { /* stockage indisponible (navigation privée) : on garde le défaut */ }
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

    // 5) E.0 : surface de la tête en espace local — sert à TOUT ce qui se pose
    //    ou se déplace sur la peau (ennemis, talismans, organes visés)
    this.headSurface = new HeadSurface(this.faceAnchor.group);
    this.headSurface.setOccluder(this.headOccluder);

    // E.2 : dessins des maux (un échec retombe sur un rond coloré)
    await preloadSprites(ARCHETYPE_LIST.map(a => a.sprite));

    // 6) Anchors organes — un anchor MindAR par landmark de visage
    //    Chaque anchor.group suit automatiquement le landmark en temps réel.
    this._initOrganAnchors();

    // 7) Anchors spawn points — même principe pour les bords du crâne
    this._initSpawnAnchors();

    // 8) Anchors tower slots — landmark pour chaque emplacement de tour
    this._initTowerSlotAnchors();

    // 8b) E.4 : landmarks des malus (yeux, bouche, narines, lèvre, menton)
    for (const index of OrganFxSystem.LANDMARKS) this.fxAnchors.set(index, this.mindarThree.addAnchor(index));

    // 9) Marqueurs debug A.2 (front/joues/menton sur faceAnchor)
    this._addTestMarkers();

    // 10) EconomySystem + init HP organes depuis ORGAN_LIST
    this.economySystem = new EconomySystem({ startingGold: BALANCE.startingGold });
    for (const organ of ORGAN_LIST) this.economySystem.addOrgan(organ.id, organ.hp, organ.maxHp);

    // 11) EnemySystem
    this.enemySystem = new EnemySystem({
      parentGroup:   this.faceAnchor.group,
      surface:       this.headSurface,
      organAnchors:  this.organAnchors,
      spawnAnchors:  this.spawnAnchors,
      isOrganAlive:  (id) => this.economySystem.isOrganAlive(id),
    });

    this.enemySystem.addEventListener('enemyKilled', (e) => {
      const { type, bounty } = e.detail;
      this.economySystem.reward(bounty);
      this.onGoldChange?.(this.economySystem.gold);
      this.audio.playEnemyDeath();
      this.onToast?.(`+${bounty}g ennemi éliminé`, 'gold');
    });

    // C.3 / E.1 : dégâts organes → UI + sons + redirection + game over
    this.enemySystem.onOrganDamage = (organId, amount) => this._handleOrganDamage(organId, amount);

    // 12) TalismanSystem (E.3)
    this.talismanSystem = new TalismanSystem({
      parentGroup:  this.faceAnchor.group,
      surface:      this.headSurface,
      camera:       this.camera,
    });
    this.talismanSystem.initSlots(this.towerSlotAnchors);
    // Accès aux ennemis (cibles, auras) et aux organes (boucliers)
    this.talismanSystem.setEnemySystem(this.enemySystem);
    this.talismanSystem.setEconomy(this.economySystem);

    // E.0 : debug des routes et des normales (touche R / bouton 🐞)
    this.debugRoutes = new DebugRoutes({
      parentGroup: this.faceAnchor.group,
      surface:     this.headSurface,
      enemySystem: this.enemySystem,
      talismanSystem: this.talismanSystem,
    });

    // E.3 : un son par fonction
    this.talismanSystem.onEffect = (core) => {
      if      (core === 'ATTACK') this.audio.playAttack();
      else if (core === 'SLOW')   this.audio.playSlow();
      else if (core === 'PUSH')   this.audio.playPush();
    };

    this.talismanSystem.addEventListener('talismanPlaced', (e) => {
      this.audio.playTalismanPlaced();
      this.onToast?.(`${e.detail.label} posée ✓`, 'success');
      this.onGoldChange?.(this.economySystem.gold);
    });

    this.talismanSystem.addEventListener('placementFailed', (e) => {
      if (e.detail.reason === 'not_enough_gold') {
        this.audio.playUIClick();
        this.onToast?.('Or insuffisant !', 'error');
      }
      this.onPlacementFailed?.(e.detail);
    });

    this.talismanSystem.addEventListener('placementModeChanged', (e) => {
      if (e.detail.active) {
        // En mode placement : allume uniquement les emplacements LIBRES (points bleus sur le visage)
        for (const slot of this.talismanSystem.slots) {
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

    // E.3 : aperçu (portée, organes couverts par l'Égide)
    this.talismanSystem.addEventListener('placementPreview', (e) => {
      const { type, covered } = e.detail;
      this.onPlacementPreview?.({ type, covered, coveredLabels: covered.map(id => this._organLabel(id)) });
    });

    // 13) E.4 : malus visibles des organes. Le maillage du visage de MindAR
    //     porte le voile des yeux (invisible tant qu'aucun œil n'est abîmé).
    this.faceMesh = this.mindarThree.addFaceMesh();
    this.scene.add(this.faceMesh);
    this.organFx = new OrganFxSystem({
      parentGroup: this.faceAnchor.group,
      camera:      this.camera,
      landmark:    (index, out) => this._landmarkLocal(index, out),
      faceMesh:    this.faceMesh,
      eyeOverlays: {
        LEFT_EYE:  document.getElementById('eye-fx-left'),
        RIGHT_EYE: document.getElementById('eye-fx-right'),
      },
      viewport: () => this.renderer.domElement.getBoundingClientRect(),
      config: BALANCE.organFx,
    });
    this.organFx.onBlurDisabled = () => this.onToast?.('Flou des yeux coupé pour garder la fluidité', 'info');

    this.onStatus('prêt');
  }

  /** E.4 : position d'un landmark suivi, dans l'espace local de faceAnchor. */
  _landmarkLocal(index, out) {
    const anchor = this.fxAnchors.get(index);
    if (!anchor) return null;
    anchor.group.getWorldPosition(out);
    return this.faceAnchor.group.worldToLocal(out);
  }

  /**
   * C.3 / E.1 : un ennemi inflige des dégâts à un organe.
   * Un organe détruit est « éteint » : les ennemis qui le visaient se redirigent
   * vers l'organe vivant le plus proche. La partie ne s'arrête que lorsque
   * tous les organes sont détruits.
   */
  _handleOrganDamage(organId, amount) {
    if (this._gameOver) return;
    if (!this.economySystem.isOrganAlive(organId)) return;
    const { absorbed, dealt, shieldBroken, justDied } = this.economySystem.damageOrgan(organId, amount);
    const now = performance.now();
    const label = this._organLabel(organId);

    // E.3 : l'Égide encaisse — couronne qui pulse + tintement (max ~3×/s par organe)
    if (absorbed > 0) {
      this.talismanSystem?.onShieldHit(organId);
      this._lastShieldSound ??= {};
      if (shieldBroken) {
        this.audio.playShieldBreak();
        this.onToast?.(`🛡 Bouclier brisé : ${label}`, 'warn');
      } else if (!this._lastShieldSound[organId] || now - this._lastShieldSound[organId] > 350) {
        this._lastShieldSound[organId] = now;
        this.audio.playShieldHit();
      }
    }

    // Throttle mise à jour UI santé (~10×/s) — forcée quand l'organe meurt
    if (justDied || now - this._lastHealthUpdate > 100) {
      this._lastHealthUpdate = now;
      this.economySystem.shieldsDirty = false;
      this.onOrganHealthChange?.(this.economySystem.organs);
    }
    if (dealt <= 0) return; // tout absorbé : l'organe n'est pas touché

    // Feedback visuel immédiat — non throttlé (flash barre + icône + écran)
    this.onOrganHit?.(organId);

    if (!justDied) {
      // Toast + son d'alerte (max 1× par organe par 3 s)
      if (!this._lastOrganToast[organId] || now - this._lastOrganToast[organId] > 3000) {
        this._lastOrganToast[organId] = now;
        this.onToast?.(`⚠ ${label} touché !`, 'warn');
        this.audio.playOrganHit();
      }
      return;
    }

    // --- L'organe vient de mourir ---
    this._deadOrganIds.add(organId);
    this.audio.playOrganHit();

    if (this.economySystem.isGameOver()) {
      this._triggerGameOver();
      return;
    }

    const remaining = this.economySystem.livingOrganIds().length;
    this.onToast?.(
      `💀 Organe détruit : ${label} — ${remaining} organe${remaining > 1 ? 's' : ''} restant${remaining > 1 ? 's' : ''}`,
      'error'
    );
    this.enemySystem.retargetFrom(organId);
  }

  _organLabel(organId) {
    return ORGAN_LIST.find(o => o.id === organId)?.label ?? organId;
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

    // Initialise le debug landmarks 3D
    initDebugLandmarks(this.mindarThree, this.scene, this.camera, this.renderer);
    // Optionnel : fallback 2D si tu peux accéder à la vidéo
    // initDebugOverlay2D(document.querySelector('video'));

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

    // Mets à jour les positions des landmarks
    updateDebugLandmarks();

    // Pause la logique de jeu (game over ou pause joueur)
    if (!this._gameOver && !this._paused) {
      this.enemySystem?.update(dt);
      this.talismanSystem?.update(dt);
      // E.4 : toboggan, les rampants dans la coulée du nez accélèrent
      if (this.enemySystem) this.organFx?.applySlide(this.enemySystem.enemies);
      // E.3 : boucliers qui se rechargent → barres du HUD (~10×/s)
      const now = performance.now();
      if (this.economySystem?.shieldsDirty && now - this._lastHealthUpdate > 100) {
        this._lastHealthUpdate = now;
        this.economySystem.shieldsDirty = false;
        this.onOrganHealthChange?.(this.economySystem.organs);
      }
    }
    // E.4 : les malus suivent les PV (y compris en pause et après la fin de partie)
    if (this.economySystem) this.organFx?.update(dt, this.economySystem.organs);
    this.debugRoutes?.update(dt);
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
      this.headSurface?.setOccluder(this.headOccluder);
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

  toggleLandmarkDebug() {
    this.landmarkDebug = !this.landmarkDebug;
    console.log('[BMAD] landmark debug =', this.landmarkDebug);
    toggleLandmarkLabels(this.landmarkDebug);
  }

  // ----------------------------------------------------------------
  // API publique calibration HeadOccluder
  // ----------------------------------------------------------------

  setHeadScale(s) {
    if (!this.headOccluder) return;
    this.headOccluder.scale.setScalar(s);
    this.headSurface?.rebuild();
  }
  setHeadOffset(y, z) {
    if (!this.headOccluder) return;
    this.headOccluder.position.set(0, y, z);
    this.headSurface?.rebuild();
  }

  /** E.0 : affiche / masque les routes des ennemis et les normales. */
  toggleRouteDebug() {
    const on = this.debugRoutes?.toggle() ?? false;
    this.onToast?.(on ? '🐞 Routes et normales : ON' : '🐞 Routes et normales : OFF', 'info');
    return on;
  }

  /** Rendu des maux rampants : 'billboard' (face caméra) ou 'flat' (à plat sur la peau). */
  get drawingStyle() { return DRAWING_STYLE.crawlers; }

  setDrawingStyle(style) {
    DRAWING_STYLE.crawlers = style === 'flat' ? 'flat' : 'billboard';
    try { localStorage.setItem(DRAWING_STYLE_KEY, DRAWING_STYLE.crawlers); } catch { /* ignoré */ }
    this.enemySystem?.refreshVisuals();
    return DRAWING_STYLE.crawlers;
  }

  /** Bascule face caméra ↔ à plat (touche B, bouton 🪧). */
  toggleDrawingStyle() {
    const style = this.setDrawingStyle(DRAWING_STYLE.crawlers === 'flat' ? 'billboard' : 'flat');
    this.onToast?.(style === 'flat' ? '🪧 Dessins : à plat sur la peau' : '🪧 Dessins : face caméra', 'info');
    return style;
  }

  getHeadCalibration() {
    if (!this.headOccluder) return null;
    return { scale: this.headOccluder.scale.x, offsetY: this.headOccluder.position.y, offsetZ: this.headOccluder.position.z };
  }

  // ----------------------------------------------------------------
  // API publique placement des talismans (C.1, E.3)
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

  /** Le joueur choisit un talisman dans la barre. @param {string} core */
  enterTalismanPlacement(core) {
    const def = TALISMANS[core];
    if (!def) return;
    if ((this.economySystem?.gold ?? 0) < def.cost) {
      this.audio.playUIClick();
      this.onToast?.('Or insuffisant !', 'error');
      this.onPlacementFailed?.({ reason: 'not_enough_gold' });
      return;
    }
    this.audio.playUIClick();
    this.talismanSystem?.enterPlacementMode(core);
  }

  /** Bouton « Annuler » */
  cancelTalismanPlacement() {
    this.talismanSystem?.exitPlacementMode();
  }

  /** Bouton « Poser ✓ » */
  confirmTalismanPlacement() {
    this.talismanSystem?.confirmPlacement((cost) => this.economySystem?.spend(cost) ?? false);
  }

  /** pointerdown sur l'AR container (en mode placement) */
  handlePlacementTap(clientX, clientY) {
    this.talismanSystem?.handleTap(clientX, clientY);
  }

  get placementMode() { return this.talismanSystem?.placementMode ?? false; }

  /** true si le joueur peut se payer ce talisman. @param {string} core */
  canAfford(core) {
    const def = TALISMANS[core];
    return !!def && (this.economySystem?.gold ?? 0) >= def.cost;
  }

  /** Or courant */
  getGold() { return this.economySystem?.gold ?? 0; }

  /** État des organes (pour init UI) */
  getOrgans() { return this.economySystem?.organs ?? {}; }

  /** E.1 : fin de partie — tous les organes sont détruits. */
  _triggerGameOver() {
    if (this._gameOver) return;
    this._gameOver = true;

    // Noms des organes, dans l'ordre où ils ont été détruits
    const deadLabels = Array.from(this._deadOrganIds, id => this._organLabel(id));

    console.log(`[BMAD] GAME OVER — tous les organes détruits : ${deadLabels.join(', ')}`);
    this.onOrganHealthChange?.(this.economySystem.organs);
    this.audio.playGameOver();
    this.onGameOver?.(deadLabels);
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
    this.talismanSystem?.dispose();
    this.organFx?.dispose();
    if (this.mindarThree) await this.mindarThree.stop();
    this.onStatus('arrêté');
  }
}