// ============================================================
// organs.js — organes vitaux
//
// Les landmarks MindAR FaceMesh et les labels sont fixes ici.
// Les HP et damageRadius viennent de balance.js.
//
// Landmarks utilisés :
//   116 = pommette gauche (sous œil gauche, SUR la surface externe)
//   345 = pommette droite (sous œil droit, SUR la surface externe)
//     4 = bout du nez
//    13 = centre lèvres
//
// ⚠ Les landmarks de paupière (159/386) sont à l'INTÉRIEUR du
// headOccluder → ennemis oscillants. On utilise les pommettes.
// ============================================================

import { BALANCE } from './balance.js';

export const ORGANS = {
  LEFT_EYE: {
    id: 'LEFT_EYE',
    label: 'Œil gauche',
    landmarkIndex: 116,
    ...BALANCE.organs.LEFT_EYE,
  },
  RIGHT_EYE: {
    id: 'RIGHT_EYE',
    label: 'Œil droit',
    landmarkIndex: 345,
    ...BALANCE.organs.RIGHT_EYE,
  },
  NOSE: {
    id: 'NOSE',
    label: 'Nez',
    landmarkIndex: 4,
    ...BALANCE.organs.NOSE,
  },
  MOUTH: {
    id: 'MOUTH',
    label: 'Bouche',
    landmarkIndex: 13,
    ...BALANCE.organs.MOUTH,
  },
};

export const ORGAN_LIST = Object.values(ORGANS);
