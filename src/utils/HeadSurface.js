// ============================================================
// HeadSurface — la surface de la tête, en espace LOCAL du faceAnchor
//
// Story E.0 : remplace SurfaceCrawler.
//
// Pourquoi :
//   - L'ancien code projetait vers l'origine du faceAnchor, qui est le
//     BOUT DU NEZ (landmark 1), situé devant la surface du HeadOccluder.
//     Les rayons traversaient la tête et touchaient parfois l'autre côté.
//   - Les anchors MindAR ont matrixAutoUpdate = false : leur .quaternion
//     reste l'identité, donc la conversion des normales world → local
//     était fausse dès que la tête tournait.
//
// Solution :
//   On « cuit » la géométrie du HeadOccluder dans l'espace local du
//   faceAnchor (une seule fois, et à chaque recalibrage). Tous les
//   raycasts se font ensuite en local, sans aucune conversion world.
//   La tête est rigide par rapport au faceAnchor, donc c'est exact.
//
// Les normales renvoyées sont les normales de sommets INTERPOLÉES
// (surface lissée, pas de facettes) et toujours orientées vers l'extérieur.
// ============================================================

import * as THREE from 'three';

const _ray     = new THREE.Raycaster();
const _origin  = new THREE.Vector3();
const _dir     = new THREE.Vector3();
const _rel     = new THREE.Matrix4();
const _hits    = [];

/** Matériau des meshes de collision (jamais rendus). FrontSide = on ne touche que l'extérieur. */
const COLLISION_MAT = new THREE.MeshBasicMaterial({ side: THREE.FrontSide });

export class HeadSurface {
  /** @param {THREE.Object3D} parentGroup  faceAnchor.group (espace de référence) */
  constructor(parentGroup) {
    this.parentGroup = parentGroup;
    this.occluder    = null;

    /** Meshes de collision en espace local (hors scène, matrixWorld = identité) */
    this.root   = new THREE.Group();
    this.center = new THREE.Vector3();   // centre de la tête (boîte englobante)
    this.radius = 1;                     // rayon de la sphère englobante
    this.version = 0;                    // incrémenté à chaque rebuild
  }

  setOccluder(occluder) {
    this.occluder = occluder;
    this.rebuild();
  }

  /** À appeler après tout changement de calibration du HeadOccluder. */
  rebuild() {
    for (const c of [...this.root.children]) { c.geometry.dispose(); this.root.remove(c); }
    if (!this.occluder) return;

    const box = new THREE.Box3();
    this.occluder.traverse((child) => {
      if (!child.isMesh) return;
      // Matrice relative child → parentGroup (produit des matrices locales)
      _rel.identity();
      for (let n = child; n && n !== this.parentGroup; n = n.parent) {
        n.updateMatrix();
        _rel.premultiply(n.matrix);
      }
      const geom = child.geometry.clone();
      geom.applyMatrix4(_rel);              // positions + normales en local
      if (!geom.attributes.normal) geom.computeVertexNormals();
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      box.union(geom.boundingBox);
      this.root.add(new THREE.Mesh(geom, COLLISION_MAT));
    });
    this.root.updateMatrixWorld(true);

    box.getCenter(this.center);
    this.radius = box.getSize(_dir).length() / 2;
    this.version++;
  }

  /**
   * Projection RADIALE : point de la surface sur la droite centre → p.
   * Sert pour poser un point quelconque (spawn, organe, emplacement, mouche).
   * @returns {{ point: THREE.Vector3, normal: THREE.Vector3 } | null}
   */
  project(p, out = null) {
    _dir.subVectors(p, this.center);
    if (_dir.lengthSq() < 1e-12) _dir.set(0, 0, 1);
    _dir.normalize();
    _origin.copy(this.center).addScaledVector(_dir, this.radius * 2.5);
    _dir.negate();
    return this._cast(_origin, _dir, this.radius * 3, out);
  }

  /**
   * Projection le long de la normale courante : rayon lancé un peu
   * au-dessus de p, vers l'intérieur. Continue d'une frame à l'autre,
   * c'est ce qui fait « glisser » les rampants sur la peau.
   * Retombe sur la projection radiale si rien n'est touché.
   */
  projectAlongNormal(p, normal, out = null) {
    const LIFT = 0.06;
    _origin.copy(p).addScaledVector(normal, LIFT);
    _dir.copy(normal).negate();
    return this._cast(_origin, _dir, LIFT * 3, out) ?? this.project(p, out);
  }

  /**
   * E.6 : premier point de peau touché par un rayon (origine et direction en
   * espace local, direction normalisée). Sert au viseur du Souffle.
   * @returns {{ point: THREE.Vector3, normal: THREE.Vector3, distance: number } | null}
   */
  raycast(origin, dir, out = null) {
    const res = this._cast(origin, dir, Infinity, out);
    if (res) res.distance = res.point.distanceTo(origin);
    return res;
  }

  /** true si p est à l'extérieur de la tête (ou au-dessus de la surface). */
  isOutside(p, margin = 0) {
    const hit = this.project(p);
    if (!hit) return true;
    return p.distanceTo(this.center) >= hit.point.distanceTo(this.center) - margin;
  }

  /** Copie de la surface en fil de fer, légèrement décollée (debug). */
  buildWireframe(color = 0x22ff88, opacity = 0.22) {
    const group = new THREE.Group();
    for (const m of this.root.children) {
      const g = m.geometry.clone();
      const pos = g.attributes.position, nor = g.attributes.normal;
      for (let i = 0; i < pos.count; i++) {
        pos.setXYZ(i,
          pos.getX(i) + nor.getX(i) * 0.004,
          pos.getY(i) + nor.getY(i) * 0.004,
          pos.getZ(i) + nor.getZ(i) * 0.004);
      }
      const wire = new THREE.LineSegments(
        new THREE.WireframeGeometry(g),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
      );
      g.dispose();
      group.add(wire);
    }
    return group;
  }

  // -------------------------------------------------------

  _cast(origin, dir, far, out) {
    _ray.set(origin, dir);
    _ray.near = 0;
    _ray.far  = far;
    _hits.length = 0;
    _ray.intersectObject(this.root, true, _hits);
    const hit = _hits[0];
    if (!hit) return null;

    const res = out ?? { point: new THREE.Vector3(), normal: new THREE.Vector3() };
    res.point.copy(hit.point);
    // Normale de sommet interpolée (surface lisse) si dispo, sinon normale de face
    res.normal.copy(hit.normal ?? hit.face.normal).normalize();
    // Toujours vers l'extérieur de la tête
    _dir.subVectors(res.point, this.center);
    if (res.normal.dot(_dir) < 0) res.normal.negate();
    return res;
  }
}
