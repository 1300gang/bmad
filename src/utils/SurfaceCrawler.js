// ============================================================
// SurfaceCrawler — algorithme de "collage" sur la surface du HeadOccluder
//
// Problème : les ennemis se déplacent dans l'espace 3D mais doivent
// rester SUR la surface du mesh de tête, comme des insectes.
//
// Solution : pour chaque ennemi à chaque frame —
//   1. On lance un rayon depuis l'EXTÉRIEUR de la tête vers le centre (0,0,0)
//   2. Si le rayon touche le mesh, on place l'ennemi au point d'impact
//      + un petit décalage le long de la normale (pour qu'il flotte légèrement
//      au-dessus et ne z-fight pas avec le mesh)
//   3. On oriente le mesh de l'ennemi selon la normale de surface
//
// IMPORTANT — espaces de coordonnées :
//   Les ennemis et le HeadOccluder sont tous dans faceAnchor.group (local).
//   Three.js Raycaster travaille en WORLD space.
//   → On convertit local→world pour caster, world→local pour positionner.
// ============================================================

import * as THREE from 'three';

// Offset au-dessus de la surface (évite le z-fighting + donne l'effet
// "posé sur la peau" plutôt que "enclavé dedans")
// Offset au-dessus de la surface
const SURFACE_OFFSET = 0.003;

// Réutilisés chaque frame
const _raycaster = new THREE.Raycaster();
const _worldPos  = new THREE.Vector3();
const _dir       = new THREE.Vector3();
const _origin    = new THREE.Vector3();
const _localHit  = new THREE.Vector3();
const _faceCenter = new THREE.Vector3();
const _up        = new THREE.Vector3(0, 1, 0);

/**
 * Clamp une position (LOCAL du parentGroup) sur la surface du headOccluder.
 *
 * Stratégie : on cast depuis l'extérieur vers le centre du visage.
 * L'origin est placé LOIN dans la direction opposée pour être sûr
 * d'être hors du mesh, quel que soit le scale world de MindAR.
 *
 * @returns {{ pos: THREE.Vector3, normal: THREE.Vector3 } | null}
 */
export function clampToSurface(localPos, headOccluder, parentGroup, extraOffset = null) {
  // 1) Local → World
  _worldPos.copy(localPos);
  parentGroup.localToWorld(_worldPos);

  // 2) Centre du visage en World (origine locale = nez)
  _faceCenter.set(0, 0, 0);
  parentGroup.localToWorld(_faceCenter);

  // 3) Direction : ennemi → centre
  _dir.subVectors(_faceCenter, _worldPos).normalize();

  // 4) Origin très loin DERRIÈRE l'ennemi (assure d'être hors du mesh
  //    même si MindAR scale beaucoup le groupe en world space)
  const distToCenter = _worldPos.distanceTo(_faceCenter);
  _origin.copy(_worldPos).addScaledVector(_dir, -(distToCenter + 1.0));

  // far = aller jusqu'au-delà du centre + marge
  _raycaster.far = distToCenter * 2 + 1.0;
  _raycaster.set(_origin, _dir);

  // 5) updateWorldMatrix pour s'assurer que le headOccluder est à jour
  headOccluder.updateWorldMatrix(true, true);
  const hits = _raycaster.intersectObject(headOccluder, true);

  if (hits.length === 0) return null;

  // Prend le HIT LE PLUS PROCHE (premiers dans la liste)
  const hit = hits[0];

  // 6) World → Local
  _localHit.copy(hit.point);
  parentGroup.worldToLocal(_localHit);

  // 7) Normale : transforme depuis l'espace de l'objet touché → world → local parentGroup
  const normalWorld = hit.face.normal.clone();
  normalWorld.transformDirection(hit.object.matrixWorld);
  const normalLocal = normalWorld.clone();
  const parentInvQuat = parentGroup.quaternion.clone().invert();
  normalLocal.applyQuaternion(parentInvQuat);

  // 8) Position = point d'impact + offset le long de la normale
  //    L'offset est passé en paramètre (demi-taille de l'ennemi) ou SURFACE_OFFSET par défaut
  const finalPos = _localHit.clone().addScaledVector(normalLocal, extraOffset ?? SURFACE_OFFSET);

  return { pos: finalPos, normal: normalLocal };
}

/**
 * Oriente un mesh pour qu'il "pose" sur la surface (Y local = normale).
 * @param {THREE.Mesh} mesh
 * @param {THREE.Vector3} normal  Normale de surface (local space)
 */
export function orientToSurface(mesh, normal) {
  // Construit une rotation qui aligne le "haut" du mesh avec la normale
  const quaternion = new THREE.Quaternion();
  quaternion.setFromUnitVectors(_up, normal.clone().normalize());
  mesh.quaternion.slerp(quaternion, 0.15); // 0.15 = smooth (éviite le jitter)
}
