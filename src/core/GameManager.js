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
// Story E.5 : niveaux (src/levels/) : récit → préparation → vague → … → victoire
// Story E.6 : pouvoir de la bouche, le Souffle (OrganPowerSystem)
// Story E.8 : pouvoirs des yeux (Temps suspendu) et du nez (Bourrasque),
//             jauge commune ; jauge pleine → bulle bonus à attraper à l'écran
//             avec un organe, qui donne son pouvoir
// Story E.7 : changer de niveau sans recharger la page. init() garde ce qui
//             ne dépend pas du niveau (MindAR, scène, ancres, surface) ;
//             _createLevelSystems() / _teardownLevel() recréent le reste.
//             switchLevel() : rejouer / niveau suivant, caméra allumée.
//             leaveLevel() : retour au menu, caméra libérée.
// ============================================================

import * as THREE from 'three';
import { MindARThree } from 'mindar-face-three';
import { AssetLoader } from './AssetLoader.js';
import { EnemySystem } from '../systems/EnemySystem.js';
import { TalismanSystem } from '../systems/TalismanSystem.js';
import { OrganFxSystem } from '../systems/OrganFxSystem.js';
import { OrganPowerSystem, POWER_DEFS } from '../systems/OrganPowerSystem.js';
import { EconomySystem } from '../systems/EconomySystem.js';
import { chapterText } from '../levels/levelFormat.js';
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
/** E.8 : position d'un organe, pour la bulle bonus (réutilisé). */
const _organPos = new THREE.Vector3();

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
    /** (deadLabels: string[], { level, wave, total }) => void — une fois, quand TOUS les organes sont détruits (E.1) */
    this.onGameOver = null;

    // --- E.5 : niveau en cours ---
    /** @type {import('../levels/levelFormat.js').Level | null} */
    this.level = null;
    /** F.5 / G.1 : remplacer les maux par défaut par les maux « en jeu » (niveaux du jeu). Mis avant setLevel / switchLevel. */
    this.swapDefaults = true;
    /** Vague courante, 0 = première : celle qu'on prépare, qui se joue ou qui vient de finir */
    this.waveIndex = 0;
    /** 'idle' | 'story' | 'prep' | 'wave' | 'victory' | 'gameover' */
    this.phase = 'idle';
    this._afterStory = null;
    this._victory = false;
    /** ({ phase, wave, total }) => void — à chaque changement de phase */
    this.onPhaseChange = null;
    /**
     * Texte de récit à afficher ; le joueur appelle continueStory() pour poursuivre.
     * ({ kind: 'intro'|'chapter'|'outro', text, level, wave, total }) => void
     */
    this.onStory = null;
    /** ({ level, organs: { id, label, hp, maxHp, alive }[] }) => void — victoire (E.5) */
    this.onVictory = null;

    // --- E.6 / E.8 : pouvoirs des organes ---
    /** (state) => void — la jauge ou le pouvoir attrapé change (élimination, bulle attrapée, tir, organe détruit) */
    this.onPowerChange = null;
    /** (state) => void — chaque image : bulle bonus, viseur, consignes, Temps suspendu */
    this.onPowerFrame = null;
    /** () => void — H.2 : chaque image, pour la bulle « touche-moi » qui suit un talisman posé */
    this.onTalismanFrame = null;
    /** ({ power, organId, x, y }) => void — E.8 : un organe vient d'attraper la bulle bonus (x, y : px écran) */
    this.onPowerCaught = null;
    /** ({ power, touched?, killed?, hit?, duration?, side? }) => void — un pouvoir vient de partir */
    this.onPowerFired = null;
    this._powerState = { available: {}, gust: {}, orb: { visible: false, x: 0, y: 0, r: 0, near: null, age: 0 } };
    this._mouthSource = null;
    this._eyesSource = null;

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

    // E.4 : maillage du visage de MindAR, commun à tous les niveaux : il porte
    //      le voile des yeux d'OrganFxSystem (invisible tant qu'aucun œil n'est abîmé)
    this.faceMesh = this.mindarThree.addFaceMesh();
    this.scene.add(this.faceMesh);

    // 10–13) E.7 : systèmes du niveau, recréés à chaque niveau sans recharger la page
    this._createLevelSystems();

    this.onStatus('prêt');
  }

  /**
   * E.7 : systèmes qui dépendent du niveau (or, PV des organes, maux, talismans,
   * pouvoirs, malus). Créés par init(), puis à chaque switchLevel() / start()
   * après un leaveLevel().
   */
  _createLevelSystems() {
    // 10) EconomySystem + init HP organes depuis ORGAN_LIST (E.5 : or de départ du niveau)
    this.economySystem = new EconomySystem({ startingGold: this.level?.startingGold ?? 0 });
    for (const organ of ORGAN_LIST) this.economySystem.addOrgan(organ.id, organ.hp, organ.maxHp);

    // 11) EnemySystem
    this.enemySystem = new EnemySystem({
      parentGroup:   this.faceAnchor.group,
      surface:       this.headSurface,
      organAnchors:  this.organAnchors,
      spawnAnchors:  this.spawnAnchors,
      isOrganAlive:  (id) => this.economySystem.isOrganAlive(id),
      camera:        this.camera,   // F.4 : les roues 3D se tournent vers elle
      swapDefaults:  this.swapDefaults, // G.1 : maux « en jeu » seulement dans les niveaux du jeu
    });

    this.enemySystem.addEventListener('enemyKilled', (e) => {
      const { type, bounty, enemy } = e.detail;
      // E.6 / E.8 : la jauge se remplit (sauf avec les victimes des pouvoirs)
      if (!enemy?.killedByPower) this.organPower?.onKill();
      this.economySystem.reward(bounty);
      this.onGoldChange?.(this.economySystem.gold);
      this.audio.playEnemyDeath();
      this.onToast?.(`+${bounty}g ennemi éliminé`, 'gold');
    });

    // C.3 / E.1 : dégâts organes → UI + sons + redirection + game over
    this.enemySystem.onOrganDamage = (organId, amount) => this._handleOrganDamage(organId, amount);

    // E.5 : tous les maux de la vague sont apparus et morts
    this.enemySystem.addEventListener('waveCleared', (e) => this._onWaveCleared(e.detail.index));

    // E.8 : fin du Temps suspendu
    this.enemySystem.addEventListener('unfrozen', () => this.audio.playUnfreeze());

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

    // E.0 : debug des routes et des normales (touche R / bouton 🐞).
    // E.7 : créé une fois, il suit les systèmes du niveau en cours.
    if (this.debugRoutes) {
      this.debugRoutes.enemySystem    = this.enemySystem;
      this.debugRoutes.talismanSystem = this.talismanSystem;
    } else {
      this.debugRoutes = new DebugRoutes({
        parentGroup: this.faceAnchor.group,
        surface:     this.headSurface,
        enemySystem: this.enemySystem,
        talismanSystem: this.talismanSystem,
      });
    }

    // E.3 : un son par fonction
    this.talismanSystem.onEffect = (core) => {
      if      (core === 'ATTACK') this.audio.playAttack();
      else if (core === 'SLOW')   this.audio.playSlow();
      else if (core === 'PUSH')   this.audio.playPush();
    };

    this.talismanSystem.addEventListener('talismanPlaced', (e) => {
      this.audio.playTalismanPlaced();
      this.onToast?.(`${e.detail.label} ${e.detail.type === 'PUSH' ? 'posé' : 'posée'} ✓`, 'success'); // l'Éventail est masculin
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

    // H.2 : fil d'un talisman posé — ouvert / fermé, perle enfilée, échec
    this.talismanSystem.addEventListener('selectionChanged', (e) => {
      this.onTalismanSelection?.(e.detail.talisman);
    });
    this.talismanSystem.addEventListener('threaded', (e) => {
      const { item, label } = e.detail;
      if (item.kind === 'bead') this.audio.playBead(); else this.audio.playFeather();
      this.onToast?.(`${label} ${item.kind === 'bead' ? 'enfilée' : 'attachée'} ✓`, 'success');
      this.onGoldChange?.(this.economySystem.gold);
      this.onThreaded?.(e.detail);
    });
    this.talismanSystem.addEventListener('threadFailed', (e) => {
      this.audio.playUIClick();
      const { reason } = e.detail;
      this.onToast?.(reason === 'not_enough_gold' ? 'Or insuffisant !' : `Impossible : ${reason}`, 'error');
    });

    // E.3 : aperçu (portée, organes couverts par l'Égide)
    this.talismanSystem.addEventListener('placementPreview', (e) => {
      const { type, covered } = e.detail;
      this.onPlacementPreview?.({ type, covered, coveredLabels: covered.map(id => this._organLabel(id)) });
    });

    // 12b) E.6 / E.8 : pouvoirs des organes (Souffle, Temps suspendu, Bourrasque)
    this.organPower = new OrganPowerSystem({
      parentGroup:  this.faceAnchor.group,
      surface:      this.headSurface,
      camera:       this.camera,
      viewport:     () => this.renderer.domElement.getBoundingClientRect(),
      isOrganAlive: (id) => this.economySystem.isOrganAlive(id),
      readMouth:    () => this._mouthOpenness(),
      readEyes:     () => this._eyesClosed(),
      freeze:       (s) => this.enemySystem.freeze(s),
      organScreen:  (id, out) => this._organScreen(id, out),
      ringAt:       (center, normal, radius) => this.talismanSystem.surfaceRing(center, normal, radius),
      config:       BALANCE.powers,
    });
    this.organPower.addEventListener('change', () => this.onPowerChange?.(this.powerState));
    // E.8 : bulle bonus — apparition, attrape par un organe, retour si l'organe meurt
    this.organPower.addEventListener('bonus', () => {
      this.audio.playBonus();
      this.onToast?.('✨ Bonus ! Touche la bulle avec un œil, le nez ou la bouche', 'success');
    });
    this.organPower.addEventListener('caught', (e) => {
      this.audio.playBreathReady();
      this._toastPowerReady(e.detail.power);
      this.onPowerCaught?.(e.detail);
    });
    this.organPower.addEventListener('released', () => {
      this.audio.playBonus();
      this.onToast?.('✨ La bulle repart : attrape-la avec un autre organe', 'info');
    });
    this.organPower.addEventListener('fired', (e) => {
      const { power } = e.detail;
      if (power === 'BREATH')      this.audio.playBreath();
      else if (power === 'FREEZE') this.audio.playFreeze();
      else                         this.audio.playGust();
      this.onPowerFired?.(e.detail);
    });
    this.organPower.addEventListener('lost', (e) => {
      const def = POWER_DEFS[e.detail.power];
      this.onToast?.(`${def.icon} ${def.lost}`, 'error');
    });

    // 13) E.4 : malus visibles des organes (le voile des yeux est porté par this.faceMesh)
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

  }

  // ----------------------------------------------------------------
  // E.7 — Changer de niveau sans recharger la page
  // ----------------------------------------------------------------

  /** Détruit les systèmes du niveau et remet la partie à zéro (MindAR, scène et ancres restent). */
  _teardownLevel() {
    this.enemySystem?.dispose();
    this.talismanSystem?.dispose();
    this.organFx?.dispose();
    this.organPower?.dispose();
    this.enemySystem = this.talismanSystem = this.organFx = this.organPower = this.economySystem = null;
    for (const { marker } of this.towerSlotAnchors) marker.visible = this.debug;
    this._gameOver   = false;
    this._victory    = false;
    this._paused     = false;
    this._afterStory = null;
    this._deadOrganIds.clear();
    this._lastOrganToast  = {};
    this._lastShieldSound = {};
    this.waveIndex = 0;
    this._setPhase('idle');
  }

  /**
   * E.7 : rejouer ou passer au niveau suivant, la caméra reste allumée.
   * L'interface appelle ensuite beginLevel().
   */
  switchLevel(level) {
    if (!this._running) throw new Error('switchLevel() : start() requis');
    this._teardownLevel();
    this.level = level;
    this._createLevelSystems();
  }

  /** E.7 : retour au menu. Systèmes du niveau détruits, caméra libérée (init() reste fait). */
  async leaveLevel() {
    this._running = false;
    this.renderer?.setAnimationLoop(null);
    this._teardownLevel();
    this.level = null;
    this._stopCamera();
    this.renderer?.clear(); // pas de dernière image figée derrière le menu
    this.onStatus('menu');
  }

  /** Coupe la caméra (le voyant s'éteint) si elle tourne. */
  _stopCamera() {
    if (this.mindarThree?.video?.srcObject) this.mindarThree.stop();
  }

  /**
   * E.6 : ouverture de la bouche, 0 (fermée) à 1 (grande ouverte), ou null sans visage.
   * Blendshape `jawOpen` de MediaPipe (fourni par MindAR 1.2.5 dans l'estimation),
   * sinon écart des lèvres (13–14) rapporté à la largeur du visage (234–454).
   */
  _mouthOpenness() {
    if (!this.faceTracked) return null;
    const est = this.mindarThree?.getLatestEstimate?.();
    if (!est) return null;
    const jaw = est.blendshapes?.categories?.find(c => c.categoryName === 'jawOpen');
    if (jaw) { this._noteMouthSource('jawOpen'); return jaw.score; }
    const L = est.metricLandmarks;
    if (!L?.[454]) return null;
    const d = (a, b) => Math.hypot(L[a][0] - L[b][0], L[a][1] - L[b][1], L[a][2] - L[b][2]);
    const width = d(234, 454);
    if (width < 1e-6) return null;
    this._noteMouthSource('lèvres');
    return Math.min(1, d(13, 14) / width / BALANCE.powers.BREATH.lipRatioFull);
  }

  /**
   * E.8 : fermeture des yeux, 0 (ouverts) à 1 (fermés), ou null sans visage.
   * On prend l'œil le MOINS fermé : il faut fermer les deux (un clin d'œil ne compte pas).
   * Blendshapes `eyeBlinkLeft` / `eyeBlinkRight`, sinon hauteur / largeur de chaque
   * œil (159–145 / 33–133 et 386–374 / 362–263), ramenée à 0–1 entre `earOpen` et `earClosed`.
   */
  _eyesClosed() {
    if (!this.faceTracked) return null;
    const est = this.mindarThree?.getLatestEstimate?.();
    if (!est) return null;
    const cats = est.blendshapes?.categories;
    const l = cats?.find(c => c.categoryName === 'eyeBlinkLeft');
    const r = cats?.find(c => c.categoryName === 'eyeBlinkRight');
    if (l && r) { this._noteEyesSource('blendshapes'); return Math.min(l.score, r.score); }
    const L = est.metricLandmarks;
    if (!L?.[386]) return null;
    const d = (a, b) => Math.hypot(L[a][0] - L[b][0], L[a][1] - L[b][1], L[a][2] - L[b][2]);
    const wl = d(33, 133), wr = d(362, 263);
    if (wl < 1e-6 || wr < 1e-6) return null;
    const ear = Math.max(d(159, 145) / wl, d(386, 374) / wr);
    const { earOpen, earClosed } = BALANCE.powers.FREEZE;
    this._noteEyesSource('paupières');
    return THREE.MathUtils.clamp((earOpen - ear) / (earOpen - earClosed), 0, 1);
  }

  _noteEyesSource(src) {
    if (this._eyesSource === src) return;
    this._eyesSource = src;
    console.log(`[BMAD] Temps suspendu : yeux fermés mesurés par ${src === 'blendshapes' ? 'les blendshapes eyeBlink' : "l'ouverture des paupières"}`);
  }

  /** E.8 : consigne quand un pouvoir vient d'être attrapé. */
  _toastPowerReady(power) {
    const def = POWER_DEFS[power];
    this.onToast?.(`${def.icon} ${def.ready} : ${def.how}`, 'success');
  }

  /**
   * E.8 : position d'un organe à l'écran (px CSS, repère de la fenêtre), pour la bulle bonus.
   * null sans visage suivi.
   */
  _organScreen(organId, out) {
    if (!this.faceTracked) return null;
    const a = this.organAnchors[organId];
    if (!a) return null;
    const v = a.anchor.group.getWorldPosition(_organPos).project(this.camera);
    if (v.z > 1) return null; // derrière la caméra
    const rect = this.renderer.domElement.getBoundingClientRect();
    out.x = rect.left + (v.x + 1) / 2 * rect.width;
    out.y = rect.top + (1 - v.y) / 2 * rect.height;
    return out;
  }

  _noteMouthSource(src) {
    if (this._mouthSource === src) return;
    this._mouthSource = src;
    console.log(`[BMAD] Souffle : ouverture de la bouche mesurée par ${src === 'jawOpen' ? 'le blendshape jawOpen' : "l'écart des lèvres"}`);
  }

  /** E.6 / E.8 : état des pouvoirs pour l'interface (objet réutilisé). */
  get powerState() {
    const p = this.organPower;
    if (!p) return null;
    const st = this._powerState;
    st.selected = p.selected; // null tant que la bulle n'est pas attrapée
    st.fill     = p.fill;
    st.charge   = p.charge;
    st.required = p.killsRequired;
    st.armed    = p.armed;
    st.bonus    = p.bonusOut; // jauge pleine, bulle à attraper
    st.lost     = p.lost;
    for (const id of Object.keys(POWER_DEFS)) st.available[id] = p.available(id);
    // Pendant une vague, jeu en cours : bulle affichée, geste écouté
    const playing = this.phase === 'wave' && !this._paused && !this._gameOver && !this._victory;
    st.active   = p.armed && playing;
    st.aiming   = st.active && p.selected === 'BREATH'; // viseur du Souffle
    const o = p.orb;
    st.orb.visible = o.visible && playing;
    st.orb.x    = o.x;
    st.orb.y    = o.y;
    st.orb.r    = o.r;
    st.orb.near = o.near;
    st.orb.age  = o.age;
    st.signal   = p.signal;
    st.trigger  = p.cfg?.trigger ?? 1;
    st.hold     = p.holdProgress;
    st.radiusPx = p.aim.radiusPx;
    st.onFace   = p.aim.hit;
    st.gust.yaw   = p.head.yaw;
    st.gust.left  = p.head.left;
    st.gust.right = p.head.right;
    // Temps suspendu en cours (rien à afficher une fois la partie finie)
    st.freezeLeft  = (this._gameOver || this._victory) ? 0 : (this.enemySystem?.freezeLeft ?? 0);
    st.freezeTotal = this.enemySystem?.freezeTotal ?? 0;
    return st;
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
    this.organPower?.onOrganDied(organId); // E.6 / E.8 : son pouvoir est peut-être perdu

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
    if (!this.level) throw new Error('setLevel() requis avant start()');
    if (!this.economySystem) this._createLevelSystems(); // E.7 : après un retour au menu
    this.onStatus('demande caméra…');
    await this.mindarThree.start();

    // Initialise le debug landmarks 3D (une seule fois : E.7 relance start() sans recharger)
    if (!this._debugLandmarksReady) {
      initDebugLandmarks(this.mindarThree, this.scene, this.camera, this.renderer);
      this._debugLandmarksReady = true;
    }
    // Optionnel : fallback 2D si tu peux accéder à la vidéo
    // initDebugOverlay2D(document.querySelector('video'));

    this._running  = true;
    this._lastTime = performance.now();
    this.onStatus('tracking actif');

    this.renderer.setAnimationLoop((t) => this._update(t));
    // E.5 : plus d'apparition automatique. L'interface appelle beginLevel()
    // une fois branchée : récit d'ouverture, puis préparation, et c'est le
    // joueur qui lance chaque vague (le temps aussi de montrer son visage).
  }

  // ----------------------------------------------------------------
  // E.5 — Niveau : récit → préparation → vague → … → victoire
  // ----------------------------------------------------------------

  /** Choisit le niveau à jouer (avant start). @param {import('../levels/levelFormat.js').Level} level */
  setLevel(level) {
    if (this._running) throw new Error('setLevel() doit précéder start()');
    this.level = level;
    this.waveIndex = 0;
    if (this.economySystem) this.economySystem.gold = level.startingGold; // init() déjà fait
  }

  /** Nombre de vagues du niveau. */
  get waveCount() { return this.level?.waves.length ?? 0; }
  /** Numéro de la vague courante (1, 2, …). */
  get waveNumber() { return this.waveIndex + 1; }
  /** La vague courante (préparée, en cours ou qui vient de finir). */
  get currentWave() { return this.level?.waves[this.waveIndex] ?? null; }
  /** true quand MindAR voit le visage (les anchors sont visibles). */
  get faceTracked() { return !!this.faceAnchor?.group.visible; }

  _setPhase(phase) {
    this.phase = phase;
    this.onPhaseChange?.({ phase, wave: this.waveNumber, total: this.waveCount });
  }

  /** Commence le niveau (après start(), une fois l'interface branchée). */
  beginLevel() {
    if (!this._running || this.phase !== 'idle') return;
    this.waveIndex = 0;
    this._showStory('intro', chapterText(this.level, 1), () => this._setPhase('prep'));
  }

  /**
   * Affiche un texte de récit, puis `next` quand le joueur continue.
   * Pas de texte (ou pas d'écran branché) : on passe directement à la suite.
   */
  _showStory(kind, text, next) {
    if (!text?.trim() || !this.onStory) { next(); return; }
    this._afterStory = next;
    this._setPhase('story');
    this.onStory({ kind, text, level: this.level, wave: this.waveNumber, total: this.waveCount });
  }

  /** Bouton « Continuer » de l'écran de récit. */
  continueStory() {
    if (this.phase !== 'story') return;
    const next = this._afterStory;
    this._afterStory = null;
    next?.();
  }

  /** Bouton « Lancer la vague » (phase de préparation). @returns {boolean} */
  launchWave() {
    if (this.phase !== 'prep' || this._gameOver || !this.currentWave) return false;
    if (!this.faceTracked) return false; // les maux partiraient de nulle part
    this.audio.playWaveStart();
    this._setPhase('wave');
    this.enemySystem.startWave(this.currentWave, this.waveIndex);
    return true;
  }

  /** Tous les maux de la vague `index` sont apparus puis morts. */
  _onWaveCleared(index) {
    if (this._gameOver || this._victory || index !== this.waveIndex) return;

    // Dernière vague : récit de fin, puis victoire
    if (this.waveIndex + 1 >= this.waveCount) {
      this._showStory('outro', this.level.story?.outro, () => this._triggerVictory());
      return;
    }

    // Bonus de fin de vague (nourrit l'économie entre les vagues)
    this.audio.playWaveCleared();
    const bonus = BALANCE.waveBonus ?? 0;
    if (bonus > 0) {
      this.economySystem.reward(bonus);
      this.onGoldChange?.(this.economySystem.gold);
    }
    this.onToast?.(`✓ Vague ${this.waveNumber} terminée${bonus > 0 ? ` · +${bonus}g` : ''}`, 'success');

    this.waveIndex++;
    this._showStory('chapter', chapterText(this.level, this.waveNumber), () => this._setPhase('prep'));
  }

  /** E.5 : toutes les vagues sont passées et il reste au moins un organe. */
  _triggerVictory() {
    if (this._gameOver || this._victory) return;
    this._victory = true;
    this.talismanSystem?.exitPlacementMode();
    this.talismanSystem?.deselect();
    const organs = ORGAN_LIST.map(({ id, label }) => {
      const { hp = 0, maxHp = 1 } = this.economySystem.organs[id] ?? {};
      return { id, label, hp, maxHp, alive: hp > 0 };
    });
    console.log(`[BMAD] VICTOIRE — ${this.level.title} : ${organs.filter(o => o.alive).length}/4 organes sauvés`);
    this.audio.playVictory();
    this._setPhase('victory');
    this.onVictory?.({ level: this.level, organs });
  }

  _update(time) {
    if (!this._running) return;
    const dt = Math.min((time - this._lastTime) / 1000, 0.1);
    this._lastTime = time;

    // Mets à jour les positions des landmarks
    updateDebugLandmarks();

    // Pause la logique de jeu (fin de partie, victoire ou pause joueur)
    if (!this._gameOver && !this._victory && !this._paused) {
      this.enemySystem?.update(dt);
      this.talismanSystem?.update(dt);
      // E.4 : toboggan, les rampants dans la coulée du nez accélèrent
      if (this.enemySystem) this.organFx?.applySlide(this.enemySystem.enemies);
      // E.6 / E.8 : pouvoirs (jauge, geste du pouvoir choisi → effet), seulement pendant une vague
      this.organPower?.update(dt, { canFire: this.phase === 'wave', enemies: this.enemySystem?.enemies ?? [] });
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
    // E.6 / E.8 : viseur, consignes, Temps suspendu (cachés en pause, hors vague, en fin de partie)
    if (this.onPowerFrame && this.organPower) this.onPowerFrame(this.powerState);
    this.onTalismanFrame?.();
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

  // ----------------------------------------------------------------
  // H.2 — Fil d'un talisman posé : perles et plume
  // ----------------------------------------------------------------

  /**
   * Toucher le visage hors placement : ouvre le fil du talisman touché.
   * @returns {object|null} le talisman, ou null (rien de posé là)
   */
  pickTalismanAt(clientX, clientY) {
    if (this._gameOver || this._victory) return null;
    const t = this.talismanSystem?.talismanAt(clientX, clientY) ?? null;
    if (t && t !== this.talismanSystem.selected) {
      this.audio.playUIClick();
      this.talismanSystem.select(t);
    }
    return t;
  }

  /** Ouvre le fil de ce talisman (conseil H.3). */
  selectTalisman(t) {
    if (this._gameOver || this._victory) return;
    this.talismanSystem?.select(t);
  }

  /**
   * Position d'un talisman posé à l'écran (px CSS, repère de la fenêtre), pour la bulle
   * « touche-moi ». null sans visage suivi.
   */
  talismanScreen(t, out) {
    const ts = this.talismanSystem;
    if (!this.faceTracked || !ts || !t) return null;
    const v = _organPos.copy(t.point);
    ts.parentGroup.localToWorld(v).project(this.camera);
    if (v.z > 1) return null; // derrière la caméra
    const rect = this.renderer.domElement.getBoundingClientRect();
    out.x = rect.left + (v.x + 1) / 2 * rect.width;
    out.y = rect.top + (1 - v.y) / 2 * rect.height;
    return out;
  }

  /** Ferme le fil. */
  deselectTalisman() { this.talismanSystem?.deselect(); }

  /** Talisman dont le fil est ouvert, ou null. */
  get selectedTalisman() { return this.talismanSystem?.selected ?? null; }

  /** Talismans posés (modèle, règles, zone…). */
  get talismans() { return this.talismanSystem?.talismans ?? []; }

  /** H.3 : Égides posées qui couvrent cet organe (conseil « organe faible »). */
  egidesCovering(organId) {
    const tg = this.enemySystem?.organTargets?.[organId];
    if (!tg) return [];
    return this.talismans.filter(t => t.rules.id === 'PROTECT' && t.point.distanceTo(tg.point) <= t.rules.range);
  }

  /** Aperçu d'une perle / plume dans le fil (portée sur la peau). */
  previewThreadItem(item) { this.talismanSystem?.previewItem(item); }

  /**
   * Enfile une perle ou attache la plume sur le talisman du fil.
   * @param {{ kind: 'bead'|'feather', id: string }} item
   */
  threadItem(item) {
    const ts = this.talismanSystem;
    if (!ts?.selected) return false;
    return ts.thread(ts.selected, item, (cost) => this.economySystem?.spend(cost) ?? false);
  }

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
    this.talismanSystem?.exitPlacementMode();
    this.talismanSystem?.deselect();
    this.onOrganHealthChange?.(this.economySystem.organs);
    this.audio.playGameOver();
    this._setPhase('gameover');
    this.onGameOver?.(deadLabels, { level: this.level, wave: this.waveNumber, total: this.waveCount });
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
    this.organPower?.dispose();
    this._stopCamera();
    this.onStatus('arrêté');
  }
}