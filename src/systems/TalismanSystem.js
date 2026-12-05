// ============================================================
// TalismanSystem — placement + règles des talismans (E.3)
// (anciennement TowerSystem : C.1 placement, C.2 tir, E.0 pose sur la peau)
//
// Placement :
//   enterPlacementMode → handleTap → confirmPlacement / exitPlacementMode
//   Aperçu : bijou fantôme + portée dessinée SUR la peau ; pour PROTECT,
//   couronnes fantômes sur les organes couverts (événement placementPreview).
//
// Un comportement par noyau (`core`) :
//   ATTACK  : tire sur le mau le plus proche à portée
//   SLOW    : aura qui ralentit les maux à portée (le plus fort gagne, pas de cumul)
//   PUSH    : impulsion périodique : recul loin de l'organe visé + petits dégâts
//   PROTECT : bouclier sur les organes à portée (EconomySystem), le plus fort
//             gagne. Couronne de perles autour de l'organe = état du bouclier
//
// Portées : distance entre le point de peau du talisman et le point de peau du
// mau (rampant) ou sa position (volant), ou le point de peau de l'organe.
// Tout est dans l'espace local de faceAnchor.group.
//
// H.0 – H.2 (phase 4) : perles et plume. Règles effectives = talismanRules()
// (volants d'abord / seulement, ×volants, éclats de l'Onyx, brûlure du Paon).
// Un talisman posé se touche pour ouvrir son fil (select) ; thread() enfile
// une perle ou attache la plume. Le cordon (Cord) pend vers le bas de l'écran.
// ============================================================

import * as THREE from 'three';
import { Projectile } from '../entities/Projectile.js';
import { buildJewel, disposeJewel, SurfaceRibbon, OrganHalo, HALO_PEARLS, Cord } from '../entities/TalismanLook.js';
import { TALISMANS, makeTalisman, talismanRules, threadBlocker, itemPrice, withItem, BEADS, FEATHERS } from '../config/talismans.js';
import { ORGANS } from '../config/organs.js';

const _worldPos = new THREE.Vector3();
const _localPos = new THREE.Vector3();
const _ndcPos   = new THREE.Vector3();
const _dir      = new THREE.Vector3();
const _p        = new THREE.Vector3();
const _e1       = new THREE.Vector3();
const _e2       = new THREE.Vector3();
const _UP       = new THREE.Vector3(0, 1, 0);
const _RIGHT    = new THREE.Vector3(1, 0, 0);
const _hit      = { point: new THREE.Vector3(), normal: new THREE.Vector3() };
const _slotHit  = { point: new THREE.Vector3(), normal: new THREE.Vector3() };
const _gLocal   = new THREE.Vector3();
const _gWorld   = new THREE.Vector3();
const _mInv     = new THREE.Matrix4();
const _tan      = new THREE.Vector3();
const _q        = new THREE.Vector3();

/** Seuil screen-space (px) pour snapper un tap vers l'emplacement le plus proche */
const TAP_THRESHOLD_PX = 100;
/** Segments d'un anneau de portée */
const RING_SEGMENTS = 48;
/** Décollement du bijou au-dessus de la peau */
const JEWEL_LIFT = 0.004;
/** Durée de l'onde de l'Éventail (s) */
const PUSH_WAVE_TIME = 0.4;
/** Délai mini entre deux sons de l'Ancre (s) */
const SLOW_SOUND_COOLDOWN = 1.5;
/** Recalcul de la forme des couronnes (l'organe bouge un peu avec les expressions) */
const HALO_RELAYOUT = 2;
/** H.2 : seuil (px) pour toucher un talisman posé */
const SELECT_THRESHOLD_PX = 70;
/** H.1 : la gravité a tourné de plus de 3° dans l'espace du visage → chemin du cordon recalculé */
const CORD_REPATH_COS = Math.cos(3 * Math.PI / 180);
/** H.0 : durée de l'éclat de l'Onyx (s) */
const BURST_TIME = 0.28;
const _burstGeo = new THREE.SphereGeometry(1, 12, 8);

export class TalismanSystem extends EventTarget {
  /**
   * @param {object}             opts
   * @param {THREE.Group}        opts.parentGroup   faceAnchor.group
   * @param {import('../utils/HeadSurface.js').HeadSurface} opts.surface
   * @param {THREE.Camera}       opts.camera
   */
  constructor({ parentGroup, surface, camera }) {
    super();
    this.parentGroup = parentGroup;
    this.surface     = surface;
    this.camera      = camera;

    /** @type {Array<{anchor, config, occupied:boolean, talisman:object|null, marker:THREE.Mesh}>} */
    this.slots       = [];
    /** Talismans posés : { model, rules, mesh, slotIndex, point, normal, cooldown, … } */
    this.talismans   = [];
    this.projectiles = [];
    this._waves      = [];   // ondes de l'Éventail en cours
    this._bursts     = [];   // H.0 : éclats de l'Onyx en cours
    this._gravity    = new THREE.Vector3(0, -1, 0); // H.1 : bas de l'écran, espace du visage

    // H.2 : talisman touché (fil ouvert), sa portée et l'aperçu d'une perle
    this._selected      = null;
    this._selRing       = null;
    this._selPreviewRing = null;
    this._selItem       = null;

    this._enemySystem = null;
    this._economy     = null;

    this._halos        = {}; // organId → OrganHalo (bouclier actif)
    this._previewHalos = {}; // organId → OrganHalo fantôme (aperçu PROTECT)

    this._placementMode     = false;
    this._selectedType      = null;   // entrée TALISMANS
    this._selectedSlotIndex = null;
    this._ghost             = null;
    this._previewRing       = null;
    this._previewSlot       = null;
    this._previewCovered    = [];

    /** (core: string) => void — sons, câblé par GameManager */
    this.onEffect = null;
  }

  /** Injecté par GameManager : ennemis à viser + organes posés sur la peau. */
  setEnemySystem(es) { this._enemySystem = es; }
  /** Injecté par GameManager : boucliers des organes (PROTECT). */
  setEconomy(econ) { this._economy = econ; }

  // -------------------------------------------------------
  // Emplacements
  // -------------------------------------------------------

  /** @param {Array<{anchor, config, marker}>} slotAnchors */
  initSlots(slotAnchors) {
    this.slots = slotAnchors.map(sa => ({
      anchor:   sa.anchor,
      config:   sa.config,
      marker:   sa.marker,
      occupied: false,
      talisman: null,
    }));
  }

  /**
   * E.0 : point de peau + normale sortante d'un emplacement (espace local faceAnchor).
   * @returns {{ point: THREE.Vector3, normal: THREE.Vector3 } | null}
   */
  slotSurface(slot, out = null) {
    slot.anchor.group.getWorldPosition(_worldPos);
    _localPos.copy(_worldPos);
    this.parentGroup.worldToLocal(_localPos);
    return this.surface.project(_localPos, out);
  }

  // -------------------------------------------------------
  // Placement
  // -------------------------------------------------------

  /** @param {string} core  'ATTACK' | 'SLOW' | 'PUSH' | 'PROTECT' */
  enterPlacementMode(core) {
    const def = TALISMANS[core];
    if (!def) return;
    if (this._placementMode) this._cleanupPlacement();
    this.deselect(); // H.2 : choisir un talisman à poser ferme le fil

    this._placementMode     = true;
    this._selectedType      = def;
    this._selectedSlotIndex = this._firstFreeSlot();
    this._previewSlot       = null;

    this._ghost = buildJewel(def.look, def.fxColor, { ghost: true });
    this.parentGroup.add(this._ghost);
    this._previewRing = new SurfaceRibbon(RING_SEGMENTS, def.fxColor, { width: 0.006, opacity: 0.85 });
    this._previewRing.mesh.visible = false;
    this.parentGroup.add(this._previewRing.mesh);

    this.dispatchEvent(new CustomEvent('placementModeChanged', { detail: { active: true, type: def } }));
  }

  exitPlacementMode() {
    if (!this._placementMode) return;
    this._cleanupPlacement();
    this.dispatchEvent(new CustomEvent('placementModeChanged', { detail: { active: false } }));
  }

  _cleanupPlacement() {
    this._placementMode     = false;
    this._selectedType      = null;
    this._selectedSlotIndex = null;
    this._previewSlot       = null;
    this._previewCovered    = [];
    if (this._ghost) { this._ghost.parent?.remove(this._ghost); disposeJewel(this._ghost); this._ghost = null; }
    if (this._previewRing) { this._previewRing.dispose(); this._previewRing = null; }
    for (const h of Object.values(this._previewHalos)) h.group.visible = false;
  }

  /**
   * Sélection d'emplacement par tap : l'emplacement libre le plus proche à l'écran.
   * @param {number} screenX  clientX
   * @param {number} screenY  clientY
   */
  handleTap(screenX, screenY) {
    if (!this._placementMode) return;
    let nearestIdx = null, nearestDist = Infinity;
    const W = window.innerWidth, H = window.innerHeight;

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (slot.occupied) continue;
      slot.anchor.group.getWorldPosition(_ndcPos);
      _ndcPos.project(this.camera);
      const sx = (_ndcPos.x *  0.5 + 0.5) * W;
      const sy = (_ndcPos.y * -0.5 + 0.5) * H;
      const d  = Math.hypot(sx - screenX, sy - screenY);
      if (d < nearestDist) { nearestDist = d; nearestIdx = i; }
    }
    if (nearestIdx !== null && nearestDist <= TAP_THRESHOLD_PX) this._selectedSlotIndex = nearestIdx;
  }

  /**
   * @param {function} spendFn  (cost:number) → boolean
   * @returns {boolean} true si le talisman a été posé
   */
  confirmPlacement(spendFn) {
    if (!this._placementMode || this._selectedSlotIndex === null) return false;
    const slotIndex = this._selectedSlotIndex;
    const slot = this.slots[slotIndex];
    const def  = this._selectedType;

    if (slot.occupied) {
      this.dispatchEvent(new CustomEvent('placementFailed', { detail: { reason: 'slot_occupied' } }));
      return false;
    }
    // Point de peau de l'emplacement (ou, à défaut, position du fantôme)
    let hit = this.slotSurface(slot, _slotHit);
    if (!hit && this._ghost) {
      hit = { point: this._ghost.position.clone(), normal: _UP.clone().applyQuaternion(this._ghost.quaternion) };
    }
    if (!hit) {
      this.dispatchEvent(new CustomEvent('placementFailed', { detail: { reason: 'no_surface' } }));
      return false;
    }
    if (!spendFn(def.cost)) {
      this.dispatchEvent(new CustomEvent('placementFailed', { detail: { reason: 'not_enough_gold' } }));
      return false;
    }

    const model = makeTalisman(def.id);
    const rules = talismanRules(model);
    const mesh  = buildJewel(model.look, rules.fxColor);
    TalismanSystem._placeAt(mesh, hit);
    this.parentGroup.add(mesh);

    const t = {
      model, rules, mesh, slotIndex,
      point:  hit.point.clone(),
      normal: hit.normal.clone(),
      cooldown: 0,   // ATTACK / PUSH : prêt tout de suite
      fx: 0,         // éclat du bijou après une action (1 → 0)
      active: false, // SLOW : agit sur au moins un mau
      soundCd: 0,
      ring: null,    // anneau de portée sur la peau (SLOW, PUSH)
      aura: null,    // SLOW : ruban d'aura permanent
      zone: slot.config.zone ?? 'cheek', // H.0 : longueur max du cordon
      spent: rules.cost,                 // H.2 : or investi (talisman + perles + plume)
      cord: null,                        // H.1 : cordon (perles + plume)
      cordG: new THREE.Vector3(),        // H.1 : gravité du dernier calcul du chemin
      cordDirty: false,
    };
    if (rules.id === 'SLOW' || rules.id === 'PUSH') t.ring = this.surfaceRing(t.point, t.normal, rules.range);
    if (rules.id === 'SLOW') {
      t.aura = new SurfaceRibbon(RING_SEGMENTS, rules.fxColor, { width: 0.01, opacity: 0.45 });
      t.aura.setPoints(t.ring.pts, t.ring.nrm, 0.005);
      this.parentGroup.add(t.aura.mesh);
    }

    slot.occupied = true;
    slot.talisman = t;
    this.talismans.push(t);

    this.dispatchEvent(new CustomEvent('talismanPlaced', {
      detail: { type: rules.id, label: rules.label, cost: rules.cost, slotIndex },
    }));
    this.exitPlacementMode();
    return true;
  }

  // -------------------------------------------------------
  // Update
  // -------------------------------------------------------

  update(dt) {
    const es = this._enemySystem;
    if (es) {
      const enemies = es.enemies;
      for (const t of this.talismans) this._updateTalisman(t, dt, enemies);

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const proj = this.projectiles[i];
        proj.update(dt, enemies);
        if (proj.dead) {
          if (proj.hit && proj.splash) this._splash(proj, enemies); // H.0 : Onyx
          proj.dispose();
          this.projectiles.splice(i, 1);
        }
      }
      this._updateWaves(dt);
      this._updateBursts(dt);
      this._updateShields(dt);
    }
    this._updateCords(dt);
    this._updateSelection();
    this._updatePlacement();
  }

  _updateTalisman(t, dt, enemies) {
    const r = t.rules;
    t.fx = Math.max(0, t.fx - dt * 4);

    switch (r.id) {
      case 'ATTACK': {
        t.cooldown -= dt;
        if (t.cooldown > 0) break;
        const target = this._nearest(t, enemies);
        if (target) { this._fire(t, target); t.cooldown = 1 / r.fireRate; }
        break;
      }
      case 'SLOW': {
        let count = 0;
        for (const e of enemies) {
          if (!e.alive || !this._inRange(t, e)) continue;
          // pas de cumul : le plus fort gagne. H.0 : Azur = plus fort sur ce qui vole
          e.slowFactor = Math.min(e.slowFactor, e.isFlyer ? (r.slowFactorAir ?? r.slowFactor) : r.slowFactor);
          count++;
        }
        t.soundCd -= dt;
        if (count > 0 && !t.active && t.soundCd <= 0) { this.onEffect?.('SLOW'); t.soundCd = SLOW_SOUND_COOLDOWN; }
        t.active = count > 0;
        // L'aura s'allume quand elle agit
        const goal = t.active ? 0.9 : 0.45;
        t.aura.material.opacity += (goal - t.aura.material.opacity) * Math.min(1, dt * 6);
        if (t.active) t.fx = Math.max(t.fx, 0.35 + 0.25 * Math.sin(performance.now() / 160));
        break;
      }
      case 'PUSH': {
        t.cooldown -= dt;
        if (t.cooldown > 0) break;
        let pushed = 0;
        for (const e of enemies) {
          if (!e.alive || !this._inRange(t, e)) continue;
          const k = e.isFlyer ? (r.airMult ?? 1) : 1; // H.0 : Azur
          e.pushBack(r.pushDistance * k);
          e.takeDamage(r.damage * k);
          pushed++;
        }
        if (!pushed) break; // n'attend pas : repousse dès qu'un mau entre
        this._spawnWave(t);
        t.fx = 1;
        t.cooldown = r.pushInterval;
        this.onEffect?.('PUSH');
        break;
      }
      // PROTECT : voir _updateShields
    }

    // Éclat du bijou à chaque action
    const ud = t.mesh.userData;
    ud.fill.emissiveIntensity  = ud.baseEmissive + 1.2 * t.fx;
    ud.pearl.emissiveIntensity = 0.45 + 1.5 * t.fx;
  }

  /** Point utilisé pour la portée : sur la peau (rampant) ou en vol (volant). */
  _inRange(t, e) {
    return t.point.distanceTo(e.groundPos) <= t.rules.range;
  }

  /**
   * Cible de l'Épine : le mau le plus proche à portée.
   * H.0 : Faucon = seulement ce qui vole ; Azur = ce qui vole d'abord.
   */
  _nearest(t, enemies) {
    const r = t.rules;
    let best = null, bestDist = Infinity, bestAir = false;
    for (const e of enemies) {
      if (!e.alive) continue;
      if (r.airOnly && !e.isFlyer) continue;
      const d = t.point.distanceTo(e.groundPos);
      if (d > r.range) continue;
      const air = !!r.airFirst && e.isFlyer;
      if ((air && !bestAir) || (air === bestAir && d < bestDist)) { bestDist = d; best = e; bestAir = air; }
    }
    return best;
  }

  _fire(t, target) {
    t.fx = 1;
    const proj = new Projectile({
      position:    t.point.clone().addScaledVector(t.normal, 0.012),
      target,
      damage:      t.rules.damage,
      color:       t.rules.fxColor,
      parentGroup: this.parentGroup,
      airMult:     t.rules.airMult ?? 1,
    });
    proj.splash = t.rules.splash ?? null; // H.0 : Onyx
    this.projectiles.push(proj);
    this.onEffect?.('ATTACK');
  }

  // -------------------------------------------------------
  // H.0 — Onyx : les tirs éclatent sur les maux autour de l'impact
  // -------------------------------------------------------

  _splash(proj, enemies) {
    const { point, enemy: hitEnemy } = proj.hit;
    const { radius, share } = proj.splash;
    for (const e of enemies) {
      if (!e.alive || e === hitEnemy) continue;
      if (e.mesh.position.distanceTo(point) > radius) continue;
      e.takeDamage(proj.damage * share * (e.isFlyer ? proj.airMult : 1));
    }
    const mat = new THREE.MeshBasicMaterial({ color: 0x3a3340, transparent: true, opacity: 0.55, depthWrite: false });
    const mesh = new THREE.Mesh(_burstGeo, mat);
    mesh.position.copy(point);
    this.parentGroup.add(mesh);
    this._bursts.push({ mesh, k: 0, radius });
  }

  _updateBursts(dt) {
    for (let i = this._bursts.length - 1; i >= 0; i--) {
      const b = this._bursts[i];
      b.k += dt / BURST_TIME;
      if (b.k >= 1) { b.mesh.parent?.remove(b.mesh); b.mesh.material.dispose(); this._bursts.splice(i, 1); continue; }
      b.mesh.scale.setScalar(b.radius * (0.3 + 0.7 * b.k));
      b.mesh.material.opacity = 0.55 * (1 - b.k);
    }
  }

  // -------------------------------------------------------
  // Éventail : onde qui s'étend sur la peau
  // -------------------------------------------------------

  _spawnWave(t) {
    const ribbon = new SurfaceRibbon(RING_SEGMENTS, t.rules.fxColor, { width: 0.012, opacity: 0.9 });
    this.parentGroup.add(ribbon.mesh);
    this._waves.push({ k: 0, ribbon, t });
    this._waveStep(this._waves[this._waves.length - 1]);
  }

  _waveStep(w) {
    const ease = 1 - (1 - w.k) * (1 - w.k);
    w.ribbon.setPoints(w.t.ring.pts, w.t.ring.nrm, 0.012, w.t.point, Math.max(0.05, ease));
    w.ribbon.material.opacity = 0.9 * (1 - w.k);
  }

  _updateWaves(dt) {
    for (let i = this._waves.length - 1; i >= 0; i--) {
      const w = this._waves[i];
      w.k += dt / PUSH_WAVE_TIME;
      if (w.k >= 1) { w.ribbon.dispose(); this._waves.splice(i, 1); continue; }
      this._waveStep(w);
    }
  }

  // -------------------------------------------------------
  // Égide : boucliers des organes
  // -------------------------------------------------------

  /** Organes vivants à portée d'un point de peau, du plus proche au plus loin. */
  coveredOrgans(point, range) {
    const econ = this._economy, targets = this._enemySystem?.organTargets ?? {};
    return Object.entries(targets)
      .filter(([id]) => !econ || econ.isOrganAlive(id))
      .map(([id, tg]) => [id, tg.point.distanceTo(point)])
      .filter(([, d]) => d <= range)
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id);
  }

  _updateShields(dt) {
    const econ = this._economy;
    if (!econ) return;
    const targets = this._enemySystem.organTargets;

    // Source de bouclier de chaque organe : l'Égide la plus forte qui le couvre
    // H.0 : Paon — les maux au contact d'un organe couvert brûlent (la plus forte brûlure gagne)
    const enemies = this._enemySystem.enemies;
    for (const id of Object.keys(econ.organs)) {
      const tg = targets[id];
      let best = null, burner = null;
      if (tg && econ.isOrganAlive(id)) {
        for (const t of this.talismans) {
          if (t.rules.id !== 'PROTECT' || t.point.distanceTo(tg.point) > t.rules.range) continue;
          if (!best || t.rules.shield > best.shield) best = t.rules;
          if (t.rules.burn > (burner?.rules.burn ?? 0)) burner = t;
        }
      }
      econ.setShieldSource(id, best);
      if (burner) {
        const radius = ORGANS[id]?.damageRadius ?? 0.07;
        for (const e of enemies) {
          if (!e.alive || e.groundPos.distanceTo(tg.point) >= radius) continue;
          e.burn(burner.rules.burn * dt);
          burner.fx = Math.max(burner.fx, 0.6);
        }
      }
    }
    econ.updateShields(dt);

    // Couronnes de perles
    for (const [id, o] of Object.entries(econ.organs)) {
      const tg = targets[id];
      let halo = this._halos[id];
      if (!(o.shieldMax > 0 && o.hp > 0 && tg)) { if (halo) halo.group.visible = false; continue; }
      if (!halo) {
        halo = this._halos[id] = new OrganHalo(TALISMANS.PROTECT.fxColor);
        this.parentGroup.add(halo.group);
      }
      halo.relayout = (halo.relayout ?? 0) - dt;
      if (!halo.group.visible || !halo.hasLayout || halo.relayout <= 0) {
        this._layoutHalo(halo, id, tg);
        halo.relayout = HALO_RELAYOUT;
      }
      halo.group.visible = true;
      halo.group.position.copy(tg.point);
      halo.setFill(o.shield / o.shieldMax);
      // Atténuée pendant le délai avant recharge, vive quand elle est pleine ou se recharge
      const waiting = o.shieldIdle < (o.shieldSource?.regenDelay ?? 0) && o.shield < o.shieldMax;
      halo.material.opacity += ((waiting ? 0.4 : 0.95) - halo.material.opacity) * Math.min(1, dt * 8);
      halo.update(dt);
    }
  }

  /** Appelé par GameManager quand un bouclier absorbe un coup. */
  onShieldHit(organId) {
    const h = this._halos[organId];
    if (h) h.pulse = 1;
  }

  _layoutHalo(halo, organId, tg) {
    const radius = ORGANS[organId]?.damageRadius ?? 0.07;
    const ring = this.surfaceRing(tg.point, tg.normal, radius, HALO_PEARLS);
    halo.setLayout(ring.pts.map((p, i) => p.clone().addScaledVector(ring.nrm[i], 0.012).sub(tg.point)));
  }

  // -------------------------------------------------------
  // Aperçu de placement
  // -------------------------------------------------------

  _updatePlacement() {
    if (!this._placementMode || !this._ghost || this._selectedSlotIndex === null) return;
    const hit = this.slotSurface(this.slots[this._selectedSlotIndex], _slotHit);
    if (!hit) return;
    TalismanSystem._placeAt(this._ghost, hit);

    if (this._previewSlot !== this._selectedSlotIndex) this._refreshPreview(hit);

    this._followPreviewHalos();
  }

  /** Couronnes fantômes : suivent les organes couverts (placement ou fil d'une Égide). */
  _followPreviewHalos() {
    const targets = this._enemySystem?.organTargets ?? {};
    for (const id of this._previewCovered) {
      const h = this._previewHalos[id];
      if (h && targets[id]) h.group.position.copy(targets[id].point);
    }
  }

  /** Nouvel emplacement sélectionné : portée sur la peau + organes couverts. */
  _refreshPreview(hit) {
    const def = this._selectedType;
    this._previewSlot = this._selectedSlotIndex;

    const ring = this.surfaceRing(hit.point, hit.normal, def.range);
    this._previewRing.setPoints(ring.pts, ring.nrm, 0.006);
    this._previewRing.mesh.visible = true;

    this._showCovered(def.id === 'PROTECT' ? this.coveredOrgans(hit.point, def.range) : [], def.fxColor);

    this.dispatchEvent(new CustomEvent('placementPreview', {
      detail: { type: def, slot: this.slots[this._previewSlot].config, covered: this._previewCovered },
    }));
  }

  /** Couronnes fantômes sur ces organes (aperçu de l'Égide), les autres cachées. */
  _showCovered(ids, color) {
    this._previewCovered = ids;
    const targets = this._enemySystem?.organTargets ?? {};
    for (const h of Object.values(this._previewHalos)) h.group.visible = false;
    for (const id of ids) {
      if (!targets[id]) continue;
      let h = this._previewHalos[id];
      if (!h) {
        h = this._previewHalos[id] = new OrganHalo(color, { ghost: true });
        this.parentGroup.add(h.group);
      }
      this._layoutHalo(h, id, targets[id]);
      h.group.visible = true;
    }
  }

  // -------------------------------------------------------
  // H.0 / H.2 — Perles et plume : enfiler, règles nouvelles
  // -------------------------------------------------------

  /** Nouveau modèle → règles, anneaux de portée, cordon. */
  _applyModel(t, model) {
    const oldRange = t.rules.range;
    t.model = model;
    t.rules = talismanRules(model);
    if (t.ring && t.rules.range !== oldRange) {
      t.ring = this.surfaceRing(t.point, t.normal, t.rules.range);
      t.aura?.setPoints(t.ring.pts, t.ring.nrm, 0.005);
    }
    if (model.beads.length || model.feather) {
      if (!t.cord) {
        t.cord = new Cord();
        this.parentGroup.add(t.cord.group);
      }
      t.cord.setItems(model.beads, model.feather);
      t.cordDirty = true;
    }
  }

  /**
   * H.2 : enfile une perle ou attache la plume sur un talisman posé.
   * @param {object} t  talisman posé
   * @param {{ kind: 'bead'|'feather', id: string }} item
   * @param {function} spendFn  (cost:number) → boolean
   * @returns {boolean}
   */
  thread(t, item, spendFn) {
    if (!t || !this.talismans.includes(t)) return false;
    const blocker = threadBlocker(t.model, t.zone, item);
    if (blocker) {
      this.dispatchEvent(new CustomEvent('threadFailed', { detail: { reason: blocker } }));
      return false;
    }
    const price = itemPrice(t.model, item);
    if (!spendFn(price)) {
      this.dispatchEvent(new CustomEvent('threadFailed', { detail: { reason: 'not_enough_gold' } }));
      return false;
    }
    t.spent += price;
    this._applyModel(t, withItem(t.model, item));
    t.fx = 1;
    const def = item.kind === 'bead' ? BEADS[item.id] : FEATHERS[item.id];
    if (this._selected === t) { this._selItem = null; this._refreshSelection(); }
    this.dispatchEvent(new CustomEvent('threaded', {
      detail: { talisman: t, item, price, label: def.fullLabel, talismanLabel: t.rules.label },
    }));
    return true;
  }

  // -------------------------------------------------------
  // H.1 — Cordons : pendent vers le bas de l'écran, sur la peau
  // -------------------------------------------------------

  /** Bas de l'écran ramené dans l'espace du visage (le visage peut être penché). */
  _updateGravity() {
    this.parentGroup.updateWorldMatrix?.(true, false);
    _mInv.copy(this.parentGroup.matrixWorld).invert();
    _gWorld.set(0, -1, 0).applyQuaternion(this.camera.quaternion);
    _gLocal.copy(_gWorld).transformDirection(_mInv);
    if (_gLocal.lengthSq() > 1e-8) this._gravity.copy(_gLocal);
  }

  _updateCords(dt) {
    let gravityDone = false;
    for (const t of this.talismans) {
      if (!t.cord) continue;
      if (!gravityDone) { this._updateGravity(); gravityDone = true; }
      if (t.cordDirty || t.cordG.dot(this._gravity) < CORD_REPATH_COS) {
        t.cord.setTargets(this._cordPath(t, this._gravity, t.cord.steps()));
        t.cordG.copy(this._gravity);
        t.cordDirty = false;
      }
      t.cord.update(dt);
    }
  }

  /**
   * Chemin du cordon sur la peau : depuis le centre du bijou, des pas de
   * longueur `steps[i]` dans le sens de la gravité (projetée sur la peau),
   * chaque point reprojeté sur la tête.
   * @returns {{ point: THREE.Vector3, normal: THREE.Vector3 }[]}
   */
  _cordPath(t, g, steps) {
    const out = [];
    const p = t.point.clone(), n = t.normal.clone();
    for (const len of steps) {
      _tan.copy(g).addScaledVector(n, -g.dot(n));
      // Peau face au bas de l'écran (dessous du menton) : on descend le long du visage
      if (_tan.lengthSq() < 0.02) _tan.set(0, -1, 0).addScaledVector(n, n.y);
      _tan.normalize();
      _q.copy(p).addScaledVector(_tan, len);
      const hit = this.surface.project(_q, _hit);
      if (hit) { p.copy(hit.point); n.copy(hit.normal); }
      else p.copy(_q);
      out.push({ point: p.clone(), normal: n.clone() });
    }
    return out;
  }

  // -------------------------------------------------------
  // H.2 — Toucher un talisman posé : son fil
  // -------------------------------------------------------

  /**
   * Le talisman posé le plus proche d'un toucher (à l'écran), ou null.
   * @param {number} screenX  clientX
   * @param {number} screenY  clientY
   */
  talismanAt(screenX, screenY) {
    let best = null, bestDist = Infinity;
    const W = window.innerWidth, H = window.innerHeight;
    for (const t of this.talismans) {
      _ndcPos.copy(t.point);
      this.parentGroup.localToWorld(_ndcPos);
      _ndcPos.project(this.camera);
      if (_ndcPos.z > 1) continue;
      const sx = (_ndcPos.x *  0.5 + 0.5) * W;
      const sy = (_ndcPos.y * -0.5 + 0.5) * H;
      const d = Math.hypot(sx - screenX, sy - screenY);
      if (d < bestDist) { bestDist = d; best = t; }
    }
    return bestDist <= SELECT_THRESHOLD_PX ? best : null;
  }

  /** Ouvre le fil d'un talisman posé : il s'allume, sa portée se dessine. */
  select(t) {
    if (!t || !this.talismans.includes(t)) return;
    if (this._placementMode) this.exitPlacementMode();
    this._selected = t;
    this._selItem = null;
    if (!this._selRing) {
      this._selRing = new SurfaceRibbon(RING_SEGMENTS, 0xffffff, { width: 0.006, opacity: 0.85 });
      this._selPreviewRing = new SurfaceRibbon(RING_SEGMENTS, 0xffffff, { width: 0.005, opacity: 0.5 });
      this.parentGroup.add(this._selRing.mesh, this._selPreviewRing.mesh);
    }
    this._refreshSelection();
    this.dispatchEvent(new CustomEvent('selectionChanged', { detail: { talisman: t } }));
  }

  /** Ferme le fil. */
  deselect() {
    if (!this._selected) return;
    this._selected = null;
    this._selItem = null;
    if (this._selRing) { this._selRing.mesh.visible = false; this._selPreviewRing.mesh.visible = false; }
    if (!this._placementMode) this._showCovered([], 0);
    this.dispatchEvent(new CustomEvent('selectionChanged', { detail: { talisman: null } }));
  }

  /** Aperçu d'une perle / plume choisie dans le fil (portée nouvelle, organes couverts). */
  previewItem(item) {
    if (!this._selected) return;
    this._selItem = item ?? null;
    this._refreshSelection();
  }

  _refreshSelection() {
    const t = this._selected;
    if (!t) return;
    const color = t.rules.fxColor;
    this._selRing.material.color.setHex(color);
    this._selPreviewRing.material.color.setHex(color);
    const ring = this.surfaceRing(t.point, t.normal, t.rules.range);
    this._selRing.setPoints(ring.pts, ring.nrm, 0.007);
    this._selRing.mesh.visible = true;

    const after = this._selItem ? talismanRules(withItem(t.model, this._selItem)) : null;
    const showAfter = after && Math.abs(after.range - t.rules.range) > 1e-6;
    if (showAfter) {
      const r2 = this.surfaceRing(t.point, t.normal, after.range);
      this._selPreviewRing.setPoints(r2.pts, r2.nrm, 0.007);
    }
    this._selPreviewRing.mesh.visible = !!showAfter;

    const range = (after ?? t.rules).range;
    this._showCovered(t.rules.id === 'PROTECT' ? this.coveredOrgans(t.point, range) : [], color);
  }

  _updateSelection() {
    const t = this._selected;
    if (!t) return;
    if (!this.talismans.includes(t)) { this.deselect(); return; }
    t.fx = Math.max(t.fx, 0.35 + 0.3 * Math.sin(performance.now() / 180));
    const ud = t.mesh.userData;
    ud.fill.emissiveIntensity  = ud.baseEmissive + 1.2 * t.fx;
    ud.pearl.emissiveIntensity = 0.45 + 1.5 * t.fx;
    this._followPreviewHalos();
  }

  /** Talisman dont le fil est ouvert (ou null). */
  get selected() { return this._selected; }

  // -------------------------------------------------------
  // Géométrie sur la peau
  // -------------------------------------------------------

  /**
   * Cercle de rayon `radius` autour d'un point de peau, posé SUR la peau :
   * chaque point est projeté sur la tête puis ajusté pour être à `radius`
   * (distance directe) du centre, comme le calcul des portées.
   * @returns {{ pts: THREE.Vector3[], nrm: THREE.Vector3[] }}
   */
  surfaceRing(center, normal, radius, count = RING_SEGMENTS) {
    _e1.crossVectors(normal, _UP);
    if (_e1.lengthSq() < 1e-6) _e1.crossVectors(normal, _RIGHT);
    _e1.normalize();
    _e2.crossVectors(normal, _e1).normalize();

    const pts = [], nrm = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      _dir.copy(_e1).multiplyScalar(Math.cos(a)).addScaledVector(_e2, Math.sin(a));
      let r = radius, ok = false;
      for (let k = 0; k < 3; k++) {
        _p.copy(center).addScaledVector(_dir, r);
        if (!this.surface.project(_p, _hit)) break;
        ok = true;
        const chord = _hit.point.distanceTo(center);
        if (chord < 1e-6 || Math.abs(chord - radius) < radius * 0.02) break;
        r *= radius / chord;
      }
      pts.push(ok ? _hit.point.clone() : _p.clone());
      nrm.push(ok ? _hit.normal.clone() : normal.clone());
    }
    return { pts, nrm };
  }

  /** Pose un objet sur la peau : position + « haut » (Y) = normale. */
  static _placeAt(obj, hit) {
    obj.position.copy(hit.point).addScaledVector(hit.normal, JEWEL_LIFT);
    obj.quaternion.setFromUnitVectors(_UP, hit.normal);
  }

  // -------------------------------------------------------
  // Helpers
  // -------------------------------------------------------

  get placementMode() { return this._placementMode; }
  get selectedType()  { return this._selectedType; }

  _firstFreeSlot() {
    const idx = this.slots.findIndex(s => !s.occupied);
    return idx >= 0 ? idx : null;
  }

  dispose() {
    this.exitPlacementMode();
    for (const p of this.projectiles) p.dispose();
    this.projectiles = [];
    for (const w of this._waves) w.ribbon.dispose();
    this._waves = [];
    for (const b of this._bursts) { b.mesh.parent?.remove(b.mesh); b.mesh.material.dispose(); }
    this._bursts = [];
    this.deselect();
    this._selRing?.dispose();
    this._selPreviewRing?.dispose();
    this._selRing = this._selPreviewRing = null;
    for (const t of this.talismans) {
      t.mesh.parent?.remove(t.mesh);
      disposeJewel(t.mesh);
      t.aura?.dispose();
      t.cord?.dispose();
    }
    this.talismans = [];
    for (const h of [...Object.values(this._halos), ...Object.values(this._previewHalos)]) h.dispose();
    this._halos = {};
    this._previewHalos = {};
    this.slots = [];
  }
}
