// ============================================================
// Emplacements de talismans — définis par landmark MindAR FaceMesh
//
// 13 emplacements, SYMÉTRIQUES gauche/droite (E.3, vérifié sur le
// modèle canonique de MindAR : chaque landmark gauche a son miroir) :
//   Front     : 10 (centre), 109 ↔ 338 (intérieur), 67 ↔ 297 (extérieur)
//   Joues     : 116 ↔ 345 (haut), 36 ↔ 266 (milieu), 147 ↔ 376 (bas)
//   Menton    : 208 ↔ 428
// E.3 : forehead_r était 168 (entre les sourcils, au centre) → 297.
//       Le menton était 175 et 199, deux points sur l'axe central à 0,05
//       l'un de l'autre → vraie paire gauche/droite 208 ↔ 428.
// ============================================================

export const TOWER_SLOTS = [
  // --- Front (5) ---
  { id: 'forehead_c',  label: 'Front centre',    landmarkIndex: 10, zone: 'forehead' },
  { id: 'forehead_l',  label: 'Front gauche ext', landmarkIndex: 67, zone: 'forehead' },
  { id: 'forehead_r',  label: 'Front droite ext', landmarkIndex: 297, zone: 'forehead' },
  { id: 'forehead_ll', label: 'Front gauche int', landmarkIndex: 109, zone: 'forehead' },
  { id: 'forehead_rr', label: 'Front droite int', landmarkIndex: 338, zone: 'forehead' },
  // --- Joue gauche (3) ---
  { id: 'cheek_l_h',  label: 'Joue gauche haut', landmarkIndex: 116, zone: 'cheek' },
  { id: 'cheek_l_m',  label: 'Joue gauche mid',  landmarkIndex: 36, zone: 'cheek' },
  { id: 'cheek_l_lo', label: 'Joue gauche bas',  landmarkIndex: 147, zone: 'cheek' },
  // --- Joue droite (3) ---
  { id: 'cheek_r_h',  label: 'Joue droite haut', landmarkIndex: 345, zone: 'cheek' },
  { id: 'cheek_r_m',  label: 'Joue droite mid',  landmarkIndex: 266, zone: 'cheek' },
  { id: 'cheek_r_lo', label: 'Joue droite bas',  landmarkIndex: 376, zone: 'cheek' },
  // --- Menton (2) ---
  { id: 'chin_l', label: 'Menton gauche', landmarkIndex: 208, zone: 'chin' },
  { id: 'chin_r', label: 'Menton droite', landmarkIndex: 428, zone: 'chin' },
];
