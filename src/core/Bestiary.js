// ============================================================
// Bestiary — les maux créés par le joueur, gardés sur l'appareil (F.0)
//
// Magasin `maux` de la base `ftd` (src/core/Store.js, G.0) : copie en
// mémoire pour les lectures synchrones, écritures en arrière-plan,
// repli en mémoire si IndexedDB est indisponible (`persistent = false`).
// ============================================================

import { makeStore, newId } from './Store.js';

/** Identifiant court et unique, lisible dans un niveau (« m-lq3k9z-4f2a »). */
export const newMauId = () => newId('m');

const store = makeStore('maux');

export const Bestiary = Object.assign(store, {
  /** Maux « en jeu » d'un archétype (F.5 : ils remplacent son dessin dans les niveaux du jeu). */
  inGame(archetype) {
    return store.list().filter(m => m.inGame && m.archetype === archetype);
  },
});
