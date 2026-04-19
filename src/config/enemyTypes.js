// ============================================================
// enemyTypes.js — types d'ennemis
//
// Les valeurs numériques (hp, speed, bounty) viennent de balance.js.
// La géométrie, la couleur et le surfaceOffset sont fixes ici.
// ============================================================

import { BALANCE } from './balance.js';

/** Points de spawn sur le pourtour du crâne (landmarks MindAR FaceMesh). */
export const BORDER_SPAWN_POINTS = [
  { name: 'oreille gauche',   landmarkIndex: 234 },
  { name: 'oreille droite',   landmarkIndex: 454 },
  { name: 'sommet crâne',     landmarkIndex: 10  },
  { name: 'tempe gauche',     landmarkIndex: 93  },
  { name: 'tempe droite',     landmarkIndex: 323 },
  { name: 'mâchoire gauche',  landmarkIndex: 172 },
  { name: 'mâchoire droite',  landmarkIndex: 397 },
  { name: 'menton',           landmarkIndex: 152 },
];

export const ENEMY_TYPES = {
  CRAWLER: {
    id: 'CRAWLER',
    geometry: { kind: 'box', size: [0.05, 0.05, 0.05] },
    color: 0xff3344,
    surfaceOffset: 0.028,   // demi-hauteur du cube + marge
    ...BALANCE.enemies.CRAWLER,
  },
  TANK: {
    id: 'TANK',
    geometry: { kind: 'box', size: [0.08, 0.08, 0.08] },
    color: 0x9b59ff,
    surfaceOffset: 0.044,   // demi-hauteur du cube + marge
    ...BALANCE.enemies.TANK,
  },
  FLYER: {
    id: 'FLYER',
    geometry: { kind: 'sphere', radius: 0.035 },
    color: 0x00d4ff,
    surfaceOffset: 0.0,     // vole — pas de surface clamping
    ...BALANCE.enemies.FLYER,
  },
};
