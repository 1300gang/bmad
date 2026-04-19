// ============================================================
// MathUtils — helpers vectoriels réutilisables
// Étoffé au fil des stories B/C (pathfinding, raycast helpers).
// ============================================================

import * as THREE from 'three';

/** Distance euclidienne entre deux Vector3. */
export function distance(a, b) {
  return a.distanceTo(b);
}

/** Lerp scalaire borné entre 0 et 1. */
export function lerp(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return a + (b - a) * k;
}

/** Crée un Vector3 réutilisable (pratique pour éviter les alloc). */
export function vec3(x = 0, y = 0, z = 0) {
  return new THREE.Vector3(x, y, z);
}
