// ============================================================
// enemyTypes.js — points d'apparition des maux
//
// E.2 : les types d'ennemis sont devenus des archétypes
//       (voir archetypes.js) et des maux (voir maux.js).
// ============================================================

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
