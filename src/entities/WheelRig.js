// ============================================================
// WheelRig — 4 roues en 3D (F.4, retour du joueur)
//
// « Juste un cercle qui tourne pour montrer que ça roule sur le visage » :
//   - 4 roues (2 de chaque côté, devant et derrière), chacune = un gros
//     anneau + une croix de rayons + un moyeu, intérieur blanc
//   - posées sur la peau, accrochées au corps par une jambe de force
//   - elles tournent selon la distance VRAIMENT parcourue (le long du sens
//     de marche) : recul → elles tournent à l'envers
//   - la roue se tourne vers la caméra : son axe pivote autour du sens de
//     roulement (elle roule donc toujours dans le bon sens). Peau vue de
//     face → roue penchée vers le corps (une roue droite serait vue par la
//     tranche) ; bord du visage → roue droite, vue de profil. Dans les deux
//     cas on voit le cercle tourner
//   - à l'arrêt (le mal attaque un organe) : patinage sur place, le corps vibre
//
// Même repère et mêmes unités que LegRig (fraction de la taille du corps).
// ============================================================

import * as THREE from 'three';

/** Rayon d'une roue (× taille du corps). */
export const WHEEL_RADIUS = 0.2;
/** Épaisseur de l'anneau (× rayon de la roue) : sert aussi à la géométrie (Rigs.js). */
export const WHEEL_TUBE = 0.22;
/** Inclinaison de l'axe vers le haut (rad) : sans caméra, et bornes quand elle se tourne vers la caméra. */
const CAMBER = 0.62;
const TILT_MIN = 0.15, TILT_MAX = 0.95;
/** Les roues tournent un peu plus vite que la route (dessin animé : ça se voit mieux). */
const SPIN_BOOST = 1.5;
/** Patinage sur place quand il attaque (rad/s). */
const BURNOUT = 9;
/** Accroches par défaut (× corps) : x = vers la droite du DESSIN, z = vers sa tête. */
const DEFAULT_MOUNTS = [
  { x: -0.3, z: 0.27 }, { x: 0.3, z: 0.27 },
  { x: -0.3, z: -0.27 }, { x: 0.3, z: -0.27 },
];

const _v = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _x = new THREE.Vector3();
const _X = new THREE.Vector3();
const _Z = new THREE.Vector3();
const _spin = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();

/**
 * Matrice d'une roue de rayon r : X = avant, Y = axe, Z = X × Y,
 * tournée de `spin` autour de l'axe (la géométrie : roue de rayon 1, axe Y).
 */
export function wheelMatrix(W, r, out) {
  _X.copy(W.fwd).addScaledVector(W.axle, -W.fwd.dot(W.axle)).normalize();
  _Z.crossVectors(_X, W.axle);
  out.makeBasis(_X, W.axle, _Z);
  out.multiply(_spin.makeRotationY(W.spin));
  out.scale(_v.set(r, r, r));
  return out.setPosition(W.center);
}

export class WheelRig {
  /**
   * @param {object} o
   * @param {number} o.body                    Taille du corps (plus grand côté, unités)
   * @param {{x:number,z:number}[]} [o.mounts] 4 accroches (× corps) : AvG, AvD, ArG, ArD
   * @param {number} [o.hipDrop]               Accroche sous le centre du corps (× corps)
   */
  constructor({ body, mounts = null, hipDrop = 0.12 }) {
    this.body = body;
    this.r = body * WHEEL_RADIUS;
    this.tube = this.r * WHEEL_TUBE;
    this.strut = body * 0.06;
    this.hipDrop = hipDrop;
    this.calm = 0.15; // ça roule : le dessin ne trottine (presque) plus
    const m = mounts?.length === 4 ? mounts : DEFAULT_MOUNTS;
    // Repère du corps : x = n × avant = GAUCHE du dessin vu de dessus → x du dessin inversé
    this.wheels = m.map((mt) => ({
      mountLocal: new THREE.Vector3(-mt.x * body, 0, mt.z * body),
      side: -mt.x < 0 ? -1 : 1,
      hip: new THREE.Vector3(),     // accroche sur le corps
      center: new THREE.Vector3(),  // centre de la roue
      axle: new THREE.Vector3(),    // axe (vers l'extérieur et le haut)
      fwd: new THREE.Vector3(),     // sens de roulement
      spin: 0,                      // angle de rotation autour de l'axe
      tilt: CAMBER,                 // inclinaison de l'axe vers le haut (rad)
    }));
    this.placed = false;
    this.bob = 0;
    this.distance = 0; // distance roulée (signée)
    this._prev = new THREE.Vector3();
    this._t = 0;
  }

  /**
   * Même interface que LegRig.update (project n'est pas utilisé : la roue suit le plan de la peau).
   * f.eye (facultatif) : position de la caméra, même espace → les roues se tournent vers elle.
   */
  update(dt, f) {
    const { root, quat, ground, n, arrived, eye } = f;
    _fwd.set(0, 0, 1).applyQuaternion(quat);
    _fwd.addScaledVector(n, -_fwd.dot(n)).normalize();
    if (this.placed) this.distance += _v.subVectors(ground, this._prev).dot(_fwd);
    if (arrived) this.distance += BURNOUT * this.r * dt / SPIN_BOOST;
    this._prev.copy(ground);

    // Vibration du corps : légère en roulant, forte en patinant
    this._t += dt;
    if (dt > 0) this.bob = this.body * (arrived ? 0.022 : 0.006) * Math.sin(this._t * 47);

    const angle = (this.distance / this.r) * SPIN_BOOST;
    // Vers la caméra, dans le plan (côté, normale) du corps
    let vx = 0, vn = 1;
    if (eye) {
      _x.set(1, 0, 0).applyQuaternion(quat);
      _x.addScaledVector(n, -_x.dot(n)).normalize();
      _v.subVectors(eye, ground);
      vx = _v.dot(_x); vn = _v.dot(n);
    }
    for (const W of this.wheels) {
      if (eye) {
        // Axe (côté s) = s·x·cos ψ + n·sin ψ, parallèle à la direction de la caméra (à π près)
        const tv = Math.atan2(vn, vx);
        let psi = W.side > 0 ? tv : Math.PI - tv;
        psi = ((psi % Math.PI) + Math.PI) % Math.PI;
        if (psi > TILT_MAX) psi = psi < (TILT_MAX + Math.PI + TILT_MIN) / 2 ? TILT_MAX : TILT_MIN;
        psi = Math.max(TILT_MIN, psi);
        W.tilt = this.placed ? W.tilt + (psi - W.tilt) * Math.min(1, dt * 6) : psi;
      }
      const lift = this.r * Math.cos(W.tilt) + this.tube;

      W.mountLocal.y = -this.hipDrop * this.body;
      W.hip.copy(W.mountLocal).applyQuaternion(quat).add(root).addScaledVector(n, this.bob);

      // Centre : dehors, à côté de l'accroche (qui est un peu à l'intérieur du trait), posé sur la peau
      const out = Math.abs(W.mountLocal.x) + this.r * Math.sin(W.tilt) + this.tube + this.body * 0.1;
      _v.set(W.side * out, 0, W.mountLocal.z).applyQuaternion(quat);
      _v.addScaledVector(n, -_v.dot(n));
      W.center.copy(ground).add(_v).addScaledVector(n, lift);

      // Axe : vers l'extérieur, incliné vers le haut
      _x.set(W.side, 0, 0).applyQuaternion(quat);
      _x.addScaledVector(n, -_x.dot(n)).normalize();
      W.axle.copy(_x).multiplyScalar(Math.cos(W.tilt)).addScaledVector(n, Math.sin(W.tilt)).normalize();
      W.fwd.copy(_fwd);
      // Même sens de roulement des deux côtés (l'axe est retourné à gauche)
      W.spin = W.side * angle;
    }
    this.placed = true;
  }

  /** Rendu 3D : jambe de force + roue (voir RigRenderer). */
  draw(out, color) {
    for (const W of this.wheels) {
      out.segment(W.hip, W.center, this.strut, color);
      out.joint(W.hip, this.strut, color);
      out.wheel(wheelMatrix(W, this.r, _m), color);
    }
  }

  /**
   * Aperçu 2D : la même roue (anneau, intérieur blanc, croix de rayons, moyeu).
   * @param {(p: THREE.Vector3) => [number, number]} toScreen
   * @param {number} unit  px par unité
   */
  draw2d(ctx, toScreen, unit, color) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const W of this.wheels) {
      const h = toScreen(W.hip), c = toScreen(W.center);
      ctx.strokeStyle = color;
      ctx.lineWidth = this.strut * 2 * unit;
      ctx.beginPath(); ctx.moveTo(...h); ctx.lineTo(...c); ctx.stroke();

      wheelMatrix(W, this.r, _m);
      const at = (x, z) => toScreen(_p.set(x, 0, z).applyMatrix4(_m));
      ctx.beginPath();
      for (let k = 0; k <= 28; k++) {
        const a = (k / 28) * Math.PI * 2;
        const [px, py] = at(Math.cos(a), Math.sin(a));
        if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      }
      ctx.fillStyle = '#f4f1ea';
      ctx.fill();
      ctx.lineWidth = this.tube * 2 * unit;
      ctx.stroke();
      ctx.lineWidth = this.r * 0.16 * 2 * unit;
      ctx.beginPath();
      ctx.moveTo(...at(-0.9, 0)); ctx.lineTo(...at(0.9, 0));
      ctx.moveTo(...at(0, -0.9)); ctx.lineTo(...at(0, 0.9));
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(c[0], c[1], this.r * 0.26 * unit, 0, Math.PI * 2); ctx.fill();
    }
  }
}
