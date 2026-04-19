// ============================================================
// towerTypes.js — types de tours
//
// Les valeurs numériques (cost, range, damage, fireRate) viennent
// de balance.js. La géométrie, la couleur et le surfaceOffset
// sont fixes ici.
// ============================================================

import { BALANCE } from './balance.js';

export const TOWER_TYPES = {
  LASER: {
    id: 'LASER',
    label: 'Laser',
    color: 0x00ff44,
    geometry: { kind: 'cylinder', radiusTop: 0.008, radiusBottom: 0.015, height: 0.06 },
    surfaceOffset: 0.03,
    ...BALANCE.towers.LASER,
  },
  MISSILE: {
    id: 'MISSILE',
    label: 'Missile',
    color: 0xff8800,
    geometry: { kind: 'box', size: [0.025, 0.05, 0.025] },
    surfaceOffset: 0.025,
    ...BALANCE.towers.MISSILE,
  },
  TESLA: {
    id: 'TESLA',
    label: 'Tesla',
    color: 0xffff00,
    geometry: { kind: 'octahedron', radius: 0.025 },
    surfaceOffset: 0.025,
    ...BALANCE.towers.TESLA,
  },
};

/** Liste ordonnée pour l'UI */
export const TOWER_LIST = Object.values(TOWER_TYPES);
