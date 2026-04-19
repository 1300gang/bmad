// ============================================================
// waves.js — configuration des vagues ennemies
//
// Les vagues sont définies dans balance.js (BALANCE.waves).
// Ce fichier exporte des alias pour la rétrocompatibilité
// avec GameManager qui utilise TEST_WAVE et WAVES.
// ============================================================

import { BALANCE } from './balance.js';

export const TEST_WAVE = BALANCE.waves[0];
export const WAVES     = BALANCE.waves;
