// ============================================================
// Emplacements de tours — définis par landmark MindAR FaceMesh
//
// 13 slots au total :
//   Forehead  : 10, 67, 297, 109, 338
//   Joue G    : 116, 36, 147
//   Joue D    : 345, 266, 376
//   Menton    : 175, 199
// ============================================================

export const TOWER_SLOTS = [
  // --- Front (5) ---
  { id: 'forehead_c',  label: 'Front centre',    landmarkIndex: 10  },
  { id: 'forehead_l',  label: 'Front gauche',     landmarkIndex: 67  },
  { id: 'forehead_r',  label: 'Front droite',     landmarkIndex: 297 },
  { id: 'forehead_ll', label: 'Front gauche ext', landmarkIndex: 109 },
  { id: 'forehead_rr', label: 'Front droite ext', landmarkIndex: 338 },
  // --- Joue gauche (3) ---
  { id: 'cheek_l_h',  label: 'Joue gauche haut', landmarkIndex: 116 },
  { id: 'cheek_l_m',  label: 'Joue gauche mid',  landmarkIndex: 36  },
  { id: 'cheek_l_lo', label: 'Joue gauche bas',  landmarkIndex: 147 },
  // --- Joue droite (3) ---
  { id: 'cheek_r_h',  label: 'Joue droite haut', landmarkIndex: 345 },
  { id: 'cheek_r_m',  label: 'Joue droite mid',  landmarkIndex: 266 },
  { id: 'cheek_r_lo', label: 'Joue droite bas',  landmarkIndex: 376 },
  // --- Menton (2) ---
  { id: 'chin_l', label: 'Menton gauche', landmarkIndex: 175 },
  { id: 'chin_r', label: 'Menton droite', landmarkIndex: 199 },
];
