// ============================================================
// OrganPowerSystem — pouvoirs des organes
//
// E.6 : le Souffle (bouche).
// E.8 : le Temps suspendu (yeux), la Bourrasque (nez), jauge commune et
//       bulle bonus.
//
// Jauge  : chaque mau éliminé par un talisman la remplit (`powers.kills`).
// Bonus  : jauge pleine → une bulle se balade à l'écran pendant la vague. Elle
//          s'écarte des organes : il faut bouger la tête pour l'attraper.
//          L'organe qui la touche donne son pouvoir (bouche = Souffle, un œil =
//          Temps suspendu, nez = Bourrasque), qui est alors armé.
// Geste  : seul celui du pouvoir attrapé est écouté, avec hystérésis
//          (déclenche au-dessus de `trigger` pendant `hold` secondes, puis il
//          faut repasser sous `rearm`) :
//            Souffle          bouche grande ouverte (0–1)
//            Temps suspendu   yeux fermés (0–1)
//            Bourrasque       tête tournée (degrés)
// Effets :
//   Souffle         dégâts + recul dans un cylindre autour du rayon caméra →
//                   centre de l'écran (viseur fixe, c'est la tête qui vise),
//                   volants compris, sauf derrière la tête
//   Temps suspendu  tous les maux figés `duration` secondes (callback `freeze`)
//   Bourrasque      les maux de la moitié du visage du côté regardé glissent
//                   vers ce côté (vers l'oreille) et prennent des dégâts
// Organe détruit = son pouvoir est perdu (les yeux : quand les deux le sont) ;
// si c'était le pouvoir attrapé, la bulle repart.
// ============================================================

import * as THREE from 'three';
import { SurfaceRibbon } from '../entities/TalismanLook.js';

/** Les trois pouvoirs : organes qui les portent et textes de l'interface. */
export const POWER_DEFS = {
  BREATH: {
    id: 'BREATH', organs: ['MOUTH'], icon: '💨', name: 'le Souffle', ready: 'Souffle prêt',
    how: 'vise avec ta tête, ouvre grand la bouche',
    lost: 'Bouche détruite : le Souffle est perdu',
  },
  FREEZE: {
    id: 'FREEZE', organs: ['LEFT_EYE', 'RIGHT_EYE'], icon: '⏳', name: 'le Temps suspendu', ready: 'Temps suspendu prêt',
    how: 'ferme les yeux une seconde',
    lost: 'Yeux détruits : le Temps suspendu est perdu',
  },
  GUST: {
    // U+FE0F : 🌬 s'affiche sinon en caractère texte sur certains systèmes
    id: 'GUST', organs: ['NOSE'], icon: '🌬\uFE0F', name: 'la Bourrasque', ready: 'Bourrasque prête',
    how: 'tourne la tête à gauche ou à droite',
    lost: 'Nez détruit : la Bourrasque est perdue',
  },
};
/** Organe → pouvoir (les deux yeux partagent le même). */
export const ORGAN_POWER = { MOUTH: 'BREATH', LEFT_EYE: 'FREEZE', RIGHT_EYE: 'FREEZE', NOSE: 'GUST' };
const ORGAN_IDS = Object.keys(ORGAN_POWER);

const _ray     = new THREE.Raycaster();
const _ndc     = new THREE.Vector2();
const _o       = new THREE.Vector3();
const _d       = new THREE.Vector3();
const _p       = new THREE.Vector3();
const _w0      = new THREE.Vector3();
const _w1      = new THREE.Vector3();
const _right   = new THREE.Vector3();
const _ax      = new THREE.Vector3();
const _fw      = new THREE.Vector3();
const _m       = new THREE.Matrix4();
const _hit     = { point: new THREE.Vector3(), normal: new THREE.Vector3(), distance: 0 };
const _scr     = { x: 0, y: 0 };

/** Durée de l'onde sur la peau (s). */
const WAVE_TIME = 0.5;
/** Couleur de l'onde du Souffle. */
const WAVE_COLOR = 0xdff4ff;

export class OrganPowerSystem extends EventTarget {
  /**
   * @param {THREE.Group} opts.parentGroup  faceAnchor.group (espace local de la tête)
   * @param {import('../utils/HeadSurface.js').HeadSurface} opts.surface
   * @param {THREE.Camera} opts.camera
   * @param {() => DOMRect} opts.viewport   rectangle écran du canvas de rendu
   * @param {(organId: string) => boolean} opts.isOrganAlive
   * @param {() => number|null} opts.readMouth  ouverture de la bouche (0–1), null si visage perdu
   * @param {() => number|null} opts.readEyes   fermeture des yeux (0–1), null si visage perdu
   * @param {(seconds: number) => void} opts.freeze  fige les maux (Temps suspendu)
   * @param {(organId: string, out: {x, y}) => ({x, y}|null)} opts.organScreen
   *   position d'un organe à l'écran (px CSS, coin haut-gauche de la fenêtre), null sans visage
   * @param {(center, normal, radius) => { pts, nrm }} [opts.ringAt]  anneau posé sur la peau
   * @param {object} opts.config  BALANCE.powers
   */
  constructor({ parentGroup, surface, camera, viewport, isOrganAlive, readMouth, readEyes, freeze,
                organScreen, ringAt = null, config }) {
    super();
    this.parentGroup  = parentGroup;
    this.surface      = surface;
    this.camera       = camera;
    this.viewport     = viewport;
    this.isOrganAlive = isOrganAlive;
    this.readMouth    = readMouth;
    this.readEyes     = readEyes;
    this.freeze       = freeze;
    this.organScreen  = organScreen;
    this.ringAt       = ringAt;
    this.config       = config;

    this.selected = null;     // pouvoir attrapé avec la bulle (E.8), null avant
    this.charge   = 0;        // éliminations accumulées
    this.signal   = 0;        // dernière mesure du geste du pouvoir choisi
    this._hold    = 0;        // temps passé au-dessus du seuil
    this._rearmed = true;     // le geste est repassé sous `rearm` depuis le dernier tir
    this._waves   = [];

    /** Souffle : point visé (local), mis à jour par update(). */
    this.aim = { hit: false, point: new THREE.Vector3(), normal: new THREE.Vector3(), radiusPx: 0 };
    /**
     * Bourrasque : orientation de la tête.
     * yaw   : degrés, + = le nez pointe vers la droite de l'écran
     * axis  : axe local (±X) qui part du côté où pointe le nez
     * xSide : côté de l'écran (+1 droite / -1 gauche) vers lequel part l'axe local +X
     * left / right : nombre de maux de chaque côté du visage, à l'écran
     */
    this.head = { yaw: 0, axis: new THREE.Vector3(1, 0, 0), xSide: 1, left: 0, right: 0 };
    /**
     * Bulle bonus (px CSS, repère de la fenêtre).
     * placed : apparue (position tirée) ; visible : à afficher (vague en cours) ;
     * near   : pouvoir de l'organe qui s'en approche (aperçu), null sinon ;
     * age    : secondes depuis son apparition.
     */
    this.orb = { placed: false, visible: false, x: 0, y: 0, r: config.BONUS.radius, heading: 0, age: 0, near: null };
    this._announced = false; // bulle déjà annoncée pour cette charge
    this._pts = ORGAN_IDS.map(id => ({ id, power: ORGAN_POWER[id], x: 0, y: 0 }));
    this._live = [];
  }

  get killsRequired() { return this.config.kills; }
  /** Réglages du pouvoir attrapé (null avant). */
  get cfg() { return this.selected ? this.config[this.selected] : null; }
  /** Jauge pleine. */
  get full() { return this.charge >= this.config.kills; }
  /** Plus aucun pouvoir disponible (tous les organes à pouvoir détruits). */
  get lost() { return !Object.keys(POWER_DEFS).some(id => this.available(id)); }
  /** Remplissage de la jauge (0–1). */
  get fill() { return this.lost ? 0 : Math.min(1, this.charge / this.config.kills); }
  /** Jauge pleine, bulle pas encore attrapée : elle doit se balader à l'écran. */
  get bonusOut() { return this.full && !this.selected && !this.lost; }
  /** Pouvoir attrapé, jauge pleine et organe du pouvoir vivant : son geste est écouté. */
  get armed() { return this.full && !!this.selected && this.available(this.selected); }
  /** Part du temps de maintien déjà faite (0–1), pour l'interface. */
  get holdProgress() { return this.cfg ? Math.min(1, this._hold / this.cfg.hold) : 0; }

  /** Le pouvoir est-il encore là (au moins un de ses organes vivant) ? */
  available(id) {
    return !!POWER_DEFS[id]?.organs.some(o => this.isOrganAlive(o));
  }

  /** Un mau vient d'être éliminé par un talisman. */
  onKill() {
    if (this.lost || this.full) return;
    this.charge++;
    if (this.full) this._announced = false; // la bulle sera annoncée à son apparition
    this._emit('change');
  }

  _setSelected(id) {
    this.selected = id;
    this.signal   = 0;
    this._hold    = 0;
    this._rearmed = false; // le geste doit d'abord revenir au repos (pas de tir au moment d'attraper)
  }

  /**
   * E.8 : l'organe `organId` touche la bulle → son pouvoir est armé.
   * Appelé par la bulle elle-même (update), public pour les tests.
   */
  catchWith(organId) {
    const power = ORGAN_POWER[organId];
    if (!this.bonusOut || !power || !this.isOrganAlive(organId)) return false;
    const o = this.orb;
    this._setSelected(power);
    o.placed = o.visible = false;
    o.near = null;
    this._emit('caught', { power, organId, x: o.x, y: o.y });
    this._emit('change');
    return true;
  }

  /** Un organe vient d'être détruit : son pouvoir est peut-être perdu. */
  onOrganDied(organId) {
    const id = ORGAN_POWER[organId];
    if (!id || this.available(id)) return;
    this._emit('lost', { power: id });
    if (this.selected === id) {
      // Le pouvoir attrapé est perdu : la bulle repart, la charge est gardée
      this._setSelected(null);
      if (this.bonusOut) {
        this._announced = true; // l'annonce « la bulle repart » remplace celle d'apparition
        this._emit('released', { power: id });
      }
    }
    this._emit('change');
  }

  /**
   * @param {number} dt
   * @param {{ canFire: boolean, enemies: import('../entities/Enemy.js').Enemy[] }} ctx
   *   canFire : une vague est en cours et le jeu n'est pas en pause
   */
  update(dt, { canFire, enemies }) {
    this._updateWaves(dt);

    // Pas encore de pouvoir : la bulle bonus se balade (jauge pleine) ou rien
    if (!this.selected) {
      this.signal = 0;
      this._hold  = 0;
      this._updateOrb(dt, canFire);
      return;
    }

    const sel = this.selected, cfg = this.cfg;
    const v = this._readSignal(sel);
    this.signal = v ?? 0;
    if (v === null || v < cfg.rearm) this._rearmed = true;

    const live = this.armed && canFire;
    if (!live) { this._hold = 0; return; }
    if (sel === 'BREATH') this._updateAim();
    if (sel === 'GUST' && v !== null) this._countSides(enemies);

    if (v !== null && this._rearmed && v >= cfg.trigger) {
      this._hold += dt;
      if (this._hold >= cfg.hold) this._fire(enemies);
    } else {
      this._hold = 0;
    }
  }

  // -------------------------------------------------------
  // Bulle bonus (E.8)
  // -------------------------------------------------------

  /** Zone où la bulle se balade : au milieu de l'écran, à l'écart du HUD et des talismans. */
  _orbBounds() {
    const W = window.innerWidth, H = window.innerHeight;
    const y0 = Math.max(H * 0.26, 120);
    return { x0: W * 0.14, x1: W * 0.86, y0, y1: Math.max(y0 + 40, Math.min(H * 0.70, H - 190)) };
  }

  /** Organes vivants visibles à l'écran (tableau réutilisé). */
  _organPoints() {
    const live = this._live;
    live.length = 0;
    for (const p of this._pts) {
      if (!this.isOrganAlive(p.id)) continue;
      const s = this.organScreen?.(p.id, _scr);
      if (!s) continue;
      p.x = s.x;
      p.y = s.y;
      live.push(p);
    }
    return live;
  }

  _updateOrb(dt, canFire) {
    const o = this.orb;
    // Hors vague (préparation, récit, pause…) : cachée ; elle réapparaît ailleurs à la vague suivante
    if (!this.bonusOut || !canFire) {
      o.visible = o.placed = false;
      o.near = null;
      return;
    }
    const { radius, reach, speed, avoid, grace } = this.config.BONUS;
    const pts = this._organPoints();
    const b = this._orbBounds();

    if (!o.placed) {
      if (!pts.length) { o.visible = false; return; } // on attend le visage pour la poser loin de lui
      this._placeOrb(pts, b, avoid);
      if (!this._announced) {
        this._announced = true;
        this._emit('bonus', { x: o.x, y: o.y });
      }
    }
    o.visible = true;
    o.r = radius;
    o.age += dt;

    // Organe le plus proche, et poussée pour s'écarter de ceux qui s'approchent
    let nearest = null, nd = Infinity, rx = 0, ry = 0;
    for (const p of pts) {
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
      if (d < nd) { nd = d; nearest = p; }
      if (d < avoid && d > 1e-3) {
        const k = 1 - d / avoid;
        rx += (dx / d) * k;
        ry += (dy / d) * k;
      }
    }

    // Balade : cap qui dérive au hasard, et qui tourne vers l'extérieur près des organes
    o.heading += (Math.random() - 0.5) * 3 * dt;
    if (rx || ry) {
      let diff = Math.atan2(ry, rx) - o.heading;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const turn = 6 * dt;
      o.heading += Math.max(-turn, Math.min(turn, diff));
    }
    o.x += Math.cos(o.heading) * speed * dt;
    o.y += Math.sin(o.heading) * speed * dt;
    // Rebond sur les bords de la zone
    if (o.x < b.x0 || o.x > b.x1) { o.x = Math.max(b.x0, Math.min(b.x1, o.x)); o.heading = Math.PI - o.heading; }
    if (o.y < b.y0 || o.y > b.y1) { o.y = Math.max(b.y0, Math.min(b.y1, o.y)); o.heading = -o.heading; }

    // Attrapée par l'organe le plus proche (après un court délai d'apparition)
    const catchD = radius + reach;
    if (nearest) {
      nd = Math.hypot(o.x - nearest.x, o.y - nearest.y);
      if (o.age >= grace && nd <= catchD) { this.catchWith(nearest.id); return; }
    }
    o.near = nearest && nd <= 2 * catchD ? nearest.power : null;
  }

  /** Pose la bulle dans la zone, loin des organes (sinon on l'attraperait sans bouger). */
  _placeOrb(pts, b, avoid) {
    const o = this.orb;
    const minD = avoid + 20;
    let bx = 0, by = 0, best = -1;
    for (let i = 0; i < 24; i++) {
      const x = b.x0 + Math.random() * (b.x1 - b.x0);
      const y = b.y0 + Math.random() * (b.y1 - b.y0);
      let d = Infinity;
      for (const p of pts) d = Math.min(d, Math.hypot(x - p.x, y - p.y));
      // Le premier point assez loin (position variée), sinon le plus éloigné trouvé
      if (d >= minD) { bx = x; by = y; best = d; break; }
      if (d > best) { bx = x; by = y; best = d; }
    }
    o.x = bx;
    o.y = by;
    o.heading = Math.random() * Math.PI * 2;
    o.age = 0;
    o.near = null;
    o.placed = true;
  }

  /** Mesure du geste du pouvoir `id` (null = visage perdu). */
  _readSignal(id) {
    if (id === 'BREATH') return this.readMouth();
    if (id === 'FREEZE') return this.readEyes();
    return this._readHead();
  }

  // -------------------------------------------------------
  // Souffle : visée
  // -------------------------------------------------------

  /** Rayon caméra → centre de l'écran, en espace local de la tête. */
  _aimRay(origin, dir) {
    const rect = this.viewport();
    const cx = window.innerWidth / 2, cy = window.innerHeight / 2;
    _ndc.set(((cx - rect.left) / rect.width) * 2 - 1, -((cy - rect.top) / rect.height) * 2 + 1);
    _ray.setFromCamera(_ndc, this.camera);
    this.parentGroup.updateWorldMatrix(true, false);
    origin.copy(_ray.ray.origin);
    this.parentGroup.worldToLocal(origin);
    dir.copy(_ray.ray.origin).add(_ray.ray.direction);
    this.parentGroup.worldToLocal(dir);
    dir.sub(origin).normalize();
  }

  _updateAim() {
    this._aimRay(_o, _d);
    const hit = this.surface.raycast(_o, _d, _hit);
    const aim = this.aim;
    aim.hit = !!hit;
    if (hit) {
      aim.point.copy(hit.point);
      aim.normal.copy(hit.normal);
    } else {
      // Rayon à côté de la tête : point du rayon le plus proche du centre de la tête
      const t = Math.max(0, _p.subVectors(this.surface.center, _o).dot(_d));
      aim.point.copy(_o).addScaledVector(_d, t);
      aim.normal.copy(_d).negate();
    }
    // Taille à l'écran de la zone d'effet, à la profondeur du point visé
    aim.radiusPx = this._screenRadius(aim.point, this.config.BREATH.radius);
  }

  /** Rayon en pixels d'un cercle de rayon `r` (local) centré en `p` (local), face caméra. */
  _screenRadius(p, r) {
    const rect = this.viewport();
    _w0.copy(p);
    this.parentGroup.localToWorld(_w0);
    const scale = this.parentGroup.getWorldScale(_p).x;
    _right.setFromMatrixColumn(this.camera.matrixWorld, 0).normalize();
    _w1.copy(_w0).addScaledVector(_right, r * scale);
    _w0.project(this.camera);
    _w1.project(this.camera);
    return Math.hypot((_w1.x - _w0.x) * rect.width / 2, (_w1.y - _w0.y) * rect.height / 2);
  }

  // -------------------------------------------------------
  // Bourrasque : orientation de la tête
  // -------------------------------------------------------

  /**
   * Rotation gauche/droite de la tête (degrés, valeur absolue), null sans visage.
   * Repère caméra : MindAR retourne l'image avant le suivi (caméra frontale),
   * le rendu 3D correspond donc déjà à ce qu'on voit : x caméra = x écran.
   */
  _readHead() {
    if (!this.parentGroup.visible) return null;
    this.parentGroup.updateWorldMatrix(true, false);
    _m.multiplyMatrices(this.camera.matrixWorldInverse, this.parentGroup.matrixWorld);
    _ax.setFromMatrixColumn(_m, 0).normalize(); // axe local +X
    _fw.setFromMatrixColumn(_m, 2).normalize(); // avant du visage (+Z local, vers la caméra)
    const h = this.head;
    h.yaw   = THREE.MathUtils.radToDeg(Math.atan2(_fw.x, _fw.z));
    h.xSide = _ax.x >= 0 ? 1 : -1;
    // L'axe local qui part du même côté de l'écran que le nez
    h.axis.set((h.yaw >= 0 ? 1 : -1) * h.xSide, 0, 0);
    return Math.abs(h.yaw);
  }

  /** Nombre de maux de chaque côté du visage, à l'écran (consigne de la Bourrasque). */
  _countSides(enemies) {
    const h = this.head;
    let left = 0, right = 0;
    for (const e of enemies) {
      if (!e.alive) continue;
      const x = e.groundPos.x - this.surface.center.x;
      if (x * h.xSide >= 0) right++; else left++;
    }
    h.left = left;
    h.right = right;
  }

  // -------------------------------------------------------
  // Tir
  // -------------------------------------------------------

  _fire(enemies) {
    const power = this.selected;
    let detail;
    if (power === 'BREATH')      detail = this._fireBreath(enemies);
    else if (power === 'FREEZE') detail = this._fireFreeze();
    else                         detail = this._fireGust(enemies);

    this.charge = 0;
    this._setSelected(null); // prochaine jauge pleine : nouvelle bulle, nouvel organe
    this._emit('fired', { power, ...detail });
    this._emit('change');
  }

  _fireBreath(enemies) {
    const { radius, damage, push } = this.config.BREATH;
    this._aimRay(_o, _d);
    const hit = this.surface.raycast(_o, _d, _hit);
    // Profondeur max : un peu au-delà du point visé (les maux derrière la tête sont à l'abri)
    const maxDepth = hit ? hit.distance + radius : Infinity;

    let touched = 0, killed = 0;
    for (const e of enemies) {
      if (!e.alive) continue;
      _p.subVectors(e.mesh.position, _o);
      const t = _p.dot(_d);
      if (t < 0 || t > maxDepth) continue;
      const off = _p.addScaledVector(_d, -t).length(); // distance au rayon de visée
      if (off > radius) continue;
      e.takeDamage(damage);
      if (e.alive) e.pushBack(push);
      else { e.killedByPower = true; killed++; }
      touched++;
    }

    this._updateAim();
    if (this.aim.hit) this._spawnWave(this.aim.point, this.aim.normal);
    return { touched, killed, hit: this.aim.hit };
  }

  _fireFreeze() {
    const { duration } = this.config.FREEZE;
    this.freeze?.(duration);
    return { duration };
  }

  /** Les maux du côté regardé (moitié du visage + marge) glissent vers ce côté. */
  _fireGust(enemies) {
    const { push, damage, margin } = this.config.GUST;
    const h = this.head, dir = h.axis;
    let touched = 0, killed = 0;
    for (const e of enemies) {
      if (!e.alive) continue;
      const x = e.groundPos.x - this.surface.center.x;
      if (x * dir.x < -margin) continue; // l'autre moitié du visage n'est pas touchée
      e.takeDamage(damage);
      if (e.alive) e.pushAlong(dir, push);
      else { e.killedByPower = true; killed++; }
      touched++;
    }
    return { touched, killed, side: h.yaw >= 0 ? 1 : -1 };
  }

  // -------------------------------------------------------
  // Onde sur la peau (Souffle)
  // -------------------------------------------------------

  _spawnWave(center, normal) {
    if (!this.ringAt) return;
    const ring = this.ringAt(center, normal, this.config.BREATH.radius);
    const ribbon = new SurfaceRibbon(ring.pts.length, WAVE_COLOR, { width: 0.02, opacity: 0.95 });
    this.parentGroup.add(ribbon.mesh);
    const w = { k: 0, ribbon, ring, center: center.clone() };
    this._waves.push(w);
    this._waveStep(w);
  }

  _waveStep(w) {
    const ease = 1 - (1 - w.k) ** 3;
    w.ribbon.setPoints(w.ring.pts, w.ring.nrm, 0.014, w.center, Math.max(0.05, ease));
    w.ribbon.material.opacity = 0.95 * (1 - w.k);
  }

  _updateWaves(dt) {
    for (let i = this._waves.length - 1; i >= 0; i--) {
      const w = this._waves[i];
      w.k += dt / WAVE_TIME;
      if (w.k >= 1) { w.ribbon.dispose(); this._waves.splice(i, 1); continue; }
      this._waveStep(w);
    }
  }

  _emit(type, detail = {}) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }

  dispose() {
    for (const w of this._waves) w.ribbon.dispose();
    this._waves = [];
  }
}
