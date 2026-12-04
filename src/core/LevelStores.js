// ============================================================
// LevelStores — niveaux créés et niveaux reçus, gardés sur l'appareil (G.0, G.5)
//
// MyLevels (magasin `levels`) : les niveaux du joueur.
//   { id, level, validated, created, updated }
//   - level     : le niveau, au format E.5 (src/levels/levelFormat.js), id = level.id (`n-…`)
//   - validated : empreinte du niveau gagné par son créateur (G.3), ou null
//                 (« traversé » = même empreinte que le niveau actuel : src/levels/fingerprint.js)
//
// Received (magasin `received`) : les niveaux ouverts depuis un fichier (G.5).
//   { id, level, maux, origin, won, created, updated }
//   - level  : le niveau, id = `r-…` (refait à l'import)
//   - maux   : les maux dessinés qu'il cite (ids `r-…~1`, `~2`…), à part du bestiaire
//   - origin : empreinte du fichier (le même fichier ouvert deux fois = pas de doublon)
//   - won    : gagné au moins une fois
// ============================================================

import { makeStore, newId } from './Store.js';

export const MINE_PREFIX     = 'n-';
export const RECEIVED_PREFIX = 'r-';

export const newLevelId    = () => newId(MINE_PREFIX.slice(0, -1));
export const newReceivedId = () => newId(RECEIVED_PREFIX.slice(0, -1));

export const MyLevels = makeStore('levels');
export const Received = makeStore('received');

// --- Maux des niveaux reçus : index id → mal, refait à chaque changement ---
const receivedMaux = new Map();
Received.subscribe(() => {
  receivedMaux.clear();
  for (const rec of Received.list()) for (const m of rec.maux ?? []) receivedMaux.set(m.id, m);
});

/** Mal dessiné d'un niveau reçu (null si inconnu). */
Received.getMau = (id) => receivedMaux.get(id) ?? null;

/** Le niveau reçu qui a cette empreinte de fichier, ou null. */
Received.findOrigin = (origin) => Received.list().find(r => r.origin === origin) ?? null;
