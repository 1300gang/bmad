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
// Rendu : draw() en 3D (Rigs.js, instances), draw2d() pour l'aperçu.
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
    this.calm = 0.35;      // le trottinement du dessin est calmé : ce sont les pattes qui marchent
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

  /** Rendu 3D : 2 tubes + 3 rotules par patte (voir RigRenderer). */
  draw(out, color) {
    const r = this.radius;
    for (const L of this.legs) {
      out.segment(L.hip, L.knee, r, color);
      out.segment(L.knee, L.foot, r, color);
      out.joint(L.hip, r, color);
      out.joint(L.knee, r * 1.12, color);
      out.joint(L.foot, r * 1.35, color);
    }
  }

  /**
   * Aperçu 2D : tubes épais coudés avec un reflet clair.
   * @param {(p: THREE.Vector3) => [number, number]} toScreen
   * @param {number} unit  px par unité
   */
  draw2d(ctx, toScreen, unit, color) {
    const lw = this.radius * 2 * unit;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const L of this.legs) {
      const pts = [L.hip, L.knee, L.foot].map(toScreen);
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(...pts[0]); ctx.lineTo(...pts[1]); ctx.lineTo(...pts[2]);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(pts[2][0], pts[2][1], lw * 0.68, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = lw * 0.3;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] - lw * 0.18, pts[0][1] - lw * 0.18);
      ctx.lineTo(pts[1][0] - lw * 0.18, pts[1][1] - lw * 0.18);
      ctx.lineTo(pts[2][0] - lw * 0.18, pts[2][1] - lw * 0.18);
      ctx.stroke();
    }
  }
}
