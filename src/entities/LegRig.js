// ============================================================
// LegRig — 4 pattes procédurales (F.4, retour du joueur)
//
// « Juste 4 pattes en tube grossier avec un coude » :
//   - chaque pied est POSÉ sur le sol (la peau) et n'en bouge pas
//   - quand le corps s'est trop éloigné d'un pied, ce pied fait un pas
//     (arc au-dessus du sol) vers une place un peu en avant
//   - les pattes marchent par paires diagonales (avant-gauche + arrière-droite,
//     puis l'autre paire) : une paire ne part que si l'autre est posée
//   - chaque patte = cuisse + jambe, coude calculé par IK à 2 os
//     (genou vers l'extérieur et vers le haut), étirée comme un tuyau
//     si le pied est trop loin
//   - à l'arrêt (le mal attaque un organe) : il piétine sur place
//
// Le même code anime les pattes en jeu (sol = peau de la tête, HeadSurface)
// et dans l'aperçu de la fiche (sol plat). Tout est en unités du parent
// (faceAnchor en jeu), dimensions en fraction de la taille du corps.
// ============================================================

import * as THREE from 'three';

/** Longueur de la cuisse et de la jambe (× taille du corps). */
export const LEG_SEGMENT = { short: 0.34, medium: 0.46, long: 0.62 };
/** Rayon des tubes (× taille du corps). */
export const LEG_RADIUS = 0.085;
/** Accroches par défaut (× taille du corps) : x = vers la droite du DESSIN, z = vers sa tête. */
const DEFAULT_HIPS = [
  { x: -0.26, z: 0.18 }, { x: 0.26, z: 0.18 },   // avant gauche, avant droite
  { x: -0.26, z: -0.18 }, { x: 0.26, z: -0.18 }, // arrière gauche, arrière droite
];
/** Paires diagonales : 0 = avant-gauche + arrière-droite, 1 = avant-droite + arrière-gauche. */
const GROUP = [0, 1, 1, 0];

const _v  = new THREE.Vector3();
const _d  = new THREE.Vector3();
const _p  = new THREE.Vector3();
const _q  = new THREE.Vector3();
const _hit = { point: new THREE.Vector3(), normal: new THREE.Vector3() };

const smooth = (t) => t * t * (3 - 2 * t);

export class LegRig {
  /**
   * @param {object} o
   * @param {number} o.body                  Taille du corps (plus grand côté, unités)
   * @param {'short'|'medium'|'long'} [o.length]
   * @param {{x:number,z:number}[]} [o.hips] 4 accroches (× corps) : AvG, AvD, ArG, ArD
   *        x vers la droite du dessin, z vers sa tête
   * @param {number} [o.hipDrop]             Accroche sous le centre du corps (× corps)
   */
  constructor({ body, length = 'medium', hips = null, hipDrop = 0.12 }) {
    this.body = body;
    this.seg = body * (LEG_SEGMENT[length] ?? LEG_SEGMENT.medium);
    this.radius = body * LEG_RADIUS;
    this.hipDrop = hipDrop;
    const h = hips?.length === 4 ? hips : DEFAULT_HIPS;
    // Repère du corps : x = n × avant, soit la GAUCHE du dessin vu de dessus → x du dessin inversé
    this.legs = h.map((hip, i) => ({
      hipLocal: new THREE.Vector3(-hip.x * body, 0, hip.z * body),
      side: -hip.x < 0 ? -1 : 1,
      front: i < 2 ? 1 : -1,
      group: GROUP[i],
      foot: new THREE.Vector3(),   // pied posé (ou en vol)
      footN: new THREE.Vector3(0, 1, 0),
      from: new THREE.Vector3(),
      to: new THREE.Vector3(),
      toN: new THREE.Vector3(0, 1, 0),
      t: 1,                        // 1 = posé
      dur: 0.15,
      arc: 1,                      // hauteur du pas (× hauteur normale)
      ideal: new THREE.Vector3(),  // place idéale du pied cette image
      far: 0,                      // distance du pied posé à sa place idéale
      hip: new THREE.Vector3(),    // résultat (pour le rendu)
      knee: new THREE.Vector3(),
    }));
    this.placed = false;
    this.bob = 0;          // décollement du corps (pattes en l'air)
    this._prev = new THREE.Vector3();
    this._speed = 0;
    this._fidget = 0;
  }

  /** Portée horizontale d'un pied au repos depuis son accroche. */
  get reach() { return this.seg * 2 * 0.62; }
  /** Distance au-delà de laquelle un pied fait un pas. */
  get stepDist() { return this.seg * 0.62; }

  /**
   * Avance l'animation.
   * @param {number} dt
   * @param {object} f  Repère du corps, en unités du parent :
   *   root (centre du corps), quat (orientation : x = côté, y = haut, z = avant),
   *   ground (point au sol sous le corps), n (normale du sol), arrived (à l'arrêt)
   * @param {(p: THREE.Vector3, n: THREE.Vector3, out: object) => object|null} project
   *   Pose un point sur le sol (le long de la normale) : { point, normal } ou null
   */
  update(dt, f, project) {
    const { root, quat, ground, n } = f;
    // Vitesse du corps (lissée) : règle la durée des pas
    if (this.placed && dt > 0) {
      const v = this._prev.distanceTo(ground) / dt;
      this._speed += (Math.min(v, 2) - this._speed) * Math.min(1, dt * 8);
    }
    this._prev.copy(ground);

    const step = this.stepDist;
    let anyUp = false;
    const busy = [false, false];
    for (const L of this.legs) if (L.t < 1) busy[L.group] = true;

    for (const L of this.legs) {
      // Accroche (hanche) en unités du parent, qui suit le rebond du corps
      L.hipLocal.y = -this.hipDrop * this.body;
      L.hip.copy(L.hipLocal).applyQuaternion(quat).add(root).addScaledVector(n, this.bob);

      // Place idéale du pied : sur le plan du sol, vers l'extérieur et vers l'avant/l'arrière
      this._ideal(L, quat, ground, n, L.ideal);

      if (!this.placed) {
        this._land(L, L.ideal, n, project);
        L.foot.copy(L.to); L.footN.copy(L.toN); L.t = 1;
      } else if (L.t < 1) {
        // En vol : interpolation douce + arc au-dessus du sol
        L.t = Math.min(1, L.t + dt / L.dur);
        const s = smooth(L.t);
        L.foot.lerpVectors(L.from, L.to, s)
          .addScaledVector(L.toN, Math.sin(Math.PI * L.t) * (step * 0.7 + this.body * 0.12) * L.arc);
        if (L.t >= 1) { L.foot.copy(L.to); L.footN.copy(L.toN); }
        else anyUp = true;
      }
      L.far = L.foot.distanceTo(L.ideal);
    }

    // Une paire part quand l'un de ses pieds est trop loin ET que l'autre paire est posée
    // (pas d'urgence : un pied BEAUCOUP trop loin part quoi qu'il arrive) ;
    // son partenaire diagonal part avec lui s'il a un peu de retard → vrai trot
    if (this.placed) {
      for (const g of [0, 1]) {
        // Un pied qui vient de se poser compte encore comme en vol cette image (busy)
        const mine = this.legs.filter(L => L.group === g && L.t >= 1);
        const go = !busy[g] && mine.some(L => (L.far > step && !busy[1 - g]) || L.far > step * 2.2);
        if (!go) continue;
        for (const L of mine) {
          if (L.far < step * 0.3) continue;
          // Atterrit un peu en avant de la place idéale, dans le sens du mouvement
          _p.copy(L.ideal);
          _d.subVectors(_p, L.foot);
          _d.addScaledVector(n, -_d.dot(n));
          if (_d.lengthSq() > 1e-12) _p.addScaledVector(_d.normalize(), step * 0.45);
          this._startStep(L, _p, n, project);
          busy[g] = true;
          anyUp = true;
        }
      }
    }

    // À l'arrêt (il mord l'organe) : piétine, une paire après l'autre
    if (this.placed && f.arrived && !busy[0] && !busy[1]) {
      this._fidget -= dt;
      if (this._fidget <= 0) {
        this._fidget = 0.05;
        const g = (this._lastGroup = 1 - (this._lastGroup ?? 0));
        for (const L of this.legs) {
          if (L.group !== g) continue;
          this._ideal(L, quat, ground, n, _p); // sur place
          this._startStep(L, _p, n, project, 0.16, 0.5);
        }
      }
    }

    this.placed = true;

    // Le corps se soulève un peu quand une paire est en l'air
    const target = anyUp ? this.body * 0.05 : 0;
    this.bob += (target - this.bob) * Math.min(1, dt * 14);

    for (const L of this.legs) this._solve(L, quat, n);
  }

  /** Place idéale d'un pied, sur le plan tangent au sol sous le corps. */
  _ideal(L, quat, ground, n, out) {
    const r = this.reach;
    _v.set(L.side * (Math.abs(L.hipLocal.x) + r * 0.78), 0, L.hipLocal.z + L.front * r * 0.42)
      .applyQuaternion(quat);
    _v.addScaledVector(n, -_v.dot(n)); // dans le plan du sol
    return out.copy(ground).add(_v);
  }

  /** Pose `p` sur le sol (pied décollé de son rayon). */
  _land(L, p, n, project) {
    const hit = project(p, n, _hit);
    if (hit) { L.to.copy(hit.point); L.toN.copy(hit.normal); }
    else { L.to.copy(p); L.toN.copy(n); }
    L.to.addScaledVector(L.toN, this.radius * 1.2);
  }

  _startStep(L, p, n, project, dur = null, arc = 1) {
    L.from.copy(L.foot);
    this._land(L, p, n, project);
    // Plus le corps va vite, plus le pas est rapide
    L.dur = dur ?? THREE.MathUtils.clamp(this.stepDist / Math.max(this._speed * 2.2, 1e-4), 0.09, 0.22);
    L.t = 0;
    L.arc = arc;
  }

  /** IK à 2 os : genou vers l'extérieur et vers le haut ; tuyau étiré si trop loin. */
  _solve(L, quat, n) {
    const a = this.seg, b = this.seg;
    _d.subVectors(L.foot, L.hip);
    const d = _d.length();
    if (d < 1e-6) { L.knee.copy(L.hip).addScaledVector(n, a); return; }
    _d.divideScalar(d);

    // Direction de pliage : côté de la patte + haut (+ un soupçon vers l'avant/l'arrière)
    _q.set(L.side, 0, L.front * 0.25).applyQuaternion(quat).addScaledVector(n, 0.9);
    _q.addScaledVector(_d, -_q.dot(_d));
    if (_q.lengthSq() < 1e-10) _q.copy(n);
    _q.normalize();

    if (d >= a + b) {
      // Trop loin : patte tendue (et étirée jusqu'au pied)
      L.knee.copy(L.hip).addScaledVector(_d, d * a / (a + b));
      return;
    }
    const along = (a * a - b * b + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, a * a - along * along));
    L.knee.copy(L.hip).addScaledVector(_d, along).addScaledVector(_q, h);
  }
}

// ------------------------------------------------------------
// Rendu en jeu : tous les tubes de tous les maux en 2 appels de dessin
// ------------------------------------------------------------

const _UPY = new THREE.Vector3(0, 1, 0);
const _m   = new THREE.Matrix4();
const _s   = new THREE.Vector3();
const _rot = new THREE.Quaternion();
const _col = new THREE.Color();

export class LegRenderer {
  /** @param {THREE.Object3D} parent  Même parent que les maux (faceAnchor.group) */
  constructor(parent, capacity = 256) {
    this.parent = parent;
    this.segGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    this.jointGeo = new THREE.SphereGeometry(1, 12, 8);
    this.mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this._alloc(capacity);
  }

  _alloc(capacity) {
    if (this.segs) { this.parent.remove(this.segs, this.joints); this.segs.dispose(); this.joints.dispose(); }
    this.capacity = capacity;
    this.segs = new THREE.InstancedMesh(this.segGeo, this.mat, capacity);
    this.joints = new THREE.InstancedMesh(this.jointGeo, this.mat, Math.ceil(capacity * 1.5));
    for (const m of [this.segs, this.joints]) {
      m.frustumCulled = false; // les instances bougent partout : pas de boîte englobante fiable
      m.count = 0;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.setColorAt(0, _col.set(0x1b1b1b));
      this.parent.add(m);
    }
  }

  /** Dessine les pattes d'une liste de { rig, color }. */
  draw(list) {
    let need = 0;
    for (const it of list) need += it.rig.legs.length * 2;
    if (need > this.capacity) this._alloc(Math.max(need, this.capacity * 2));
    let ns = 0, nj = 0;
    for (const { rig, color } of list) {
      _col.set(color ?? 0x1b1b1b);
      const r = rig.radius;
      for (const L of rig.legs) {
        ns = this._seg(ns, L.hip, L.knee, r);
        ns = this._seg(ns, L.knee, L.foot, r);
        nj = this._joint(nj, L.knee, r * 1.12);
        nj = this._joint(nj, L.foot, r * 1.35);
        nj = this._joint(nj, L.hip, r);
        // Couleurs : même encre pour toute la patte
        this.segs.setColorAt(ns - 2, _col); this.segs.setColorAt(ns - 1, _col);
        for (let k = 1; k <= 3; k++) this.joints.setColorAt(nj - k, _col);
      }
    }
    this.segs.count = ns;
    this.joints.count = nj;
    for (const m of [this.segs, this.joints]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  _seg(i, a, b, r) {
    _d.subVectors(b, a);
    const len = _d.length();
    if (len < 1e-7) _d.set(0, 1, 0); else _d.divideScalar(len);
    _rot.setFromUnitVectors(_UPY, _d);
    _p.addVectors(a, b).multiplyScalar(0.5);
    _m.compose(_p, _rot, _s.set(r, Math.max(len, 1e-6), r));
    this.segs.setMatrixAt(i, _m);
    return i + 1;
  }

  _joint(i, p, r) {
    _m.makeScale(r, r, r).setPosition(p);
    this.joints.setMatrixAt(i, _m);
    return i + 1;
  }

  dispose() {
    this.parent.remove(this.segs, this.joints);
    this.segs.dispose(); this.joints.dispose();
    this.segGeo.dispose(); this.jointGeo.dispose(); this.mat.dispose();
  }
}
