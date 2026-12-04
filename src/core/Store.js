// ============================================================
// Store — collections gardées sur l'appareil (F.0, G.0)
//
// Une base IndexedDB `ftd`, un magasin par collection :
//   - `maux`     : le bestiaire du joueur (F.0)
//   - `levels`   : les niveaux qu'il a créés (G.0)
//   - `received` : les niveaux reçus d'un proche (G.5)
//
// makeStore(nom) : une copie en mémoire sert toutes les lectures
// (synchrones : le jeu demande un mal au moment de le faire apparaître),
// les écritures partent en arrière-plan.
//
// Si IndexedDB est indisponible (navigation privée, stockage bloqué),
// tout marche en mémoire jusqu'au rechargement (`persistent = false`).
// ============================================================

const DB_NAME    = 'ftd';
const DB_VERSION = 2;          // 1 = F.0 (maux) ; 2 = G.0 (+ levels, received)
const STORES     = ['maux', 'levels', 'received'];

/** Ouverture unique, partagée par toutes les collections. @type {Promise<IDBDatabase>|null} */
let opening = null;

function openDb() {
  opening ??= new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('IndexedDB absent')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      // Les magasins déjà là (le bestiaire de la version 1) sont gardés
      for (const name of STORES) {
        if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB bloquée (le jeu est-il ouvert dans un autre onglet ?)'));
  });
  return opening;
}

/** Identifiant court et unique : `<préfixe>-<temps base 36>-<4 caractères>` (« m-lq3k9z-4f2a »). */
export function newId(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`;
}

/**
 * Collection gardée sur l'appareil. Chaque élément est un objet avec un `id` texte.
 * @param {string} name  Magasin IndexedDB (voir STORES)
 */
export function makeStore(name) {
  /** id → élément */
  const items = new Map();
  /** @type {Set<() => void>} appelés après chaque changement */
  const listeners = new Set();
  let db = null;
  let loaded = false;

  function tx(mode, fn) {
    if (!db) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const t = db.transaction(name, mode);
      fn(t.objectStore(name));
      t.oncomplete = () => resolve();
      t.onerror    = () => reject(t.error);
      t.onabort    = () => reject(t.error);
    });
  }

  const store = {
    /** false si rien ne sera gardé après un rechargement. */
    persistent: true,

    /** Charge la collection (une fois, au démarrage). Ne lève jamais d'erreur. */
    async load() {
      if (loaded) return;
      loaded = true;
      try {
        db = await openDb();
        const all = await new Promise((resolve, reject) => {
          const req = db.transaction(name, 'readonly').objectStore(name).getAll();
          req.onsuccess = () => resolve(req.result ?? []);
          req.onerror   = () => reject(req.error);
        });
        for (const it of all) if (it && typeof it.id === 'string') items.set(it.id, it);
      } catch (err) {
        console.warn(`[BMAD] « ${name} » en mémoire seulement :`, err?.message ?? err);
        db = null;
        store.persistent = false;
      }
      store._notify();
    },

    /** Éléments, du plus récent au plus ancien (date de création). */
    list() {
      return [...items.values()].sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
    },

    get(id) { return items.get(id) ?? null; },
    has(id) { return items.has(id); },
    get size() { return items.size; },

    /** Ajoute ou remplace un élément. L'écriture sur l'appareil part en arrière-plan. */
    put(item) {
      item.updated = Date.now();
      item.created ??= item.updated;
      items.set(item.id, item);
      store._notify();
      return tx('readwrite', s => s.put(item)).catch(err => store._failed(err));
    },

    /** Ajoute ou remplace plusieurs éléments en une transaction. */
    putMany(list) {
      const now = Date.now();
      for (const it of list) { it.updated = now; it.created ??= now; items.set(it.id, it); }
      store._notify();
      return tx('readwrite', s => { for (const it of list) s.put(it); }).catch(err => store._failed(err));
    },

    remove(id) {
      items.delete(id);
      store._notify();
      return tx('readwrite', s => s.delete(id)).catch(err => store._failed(err));
    },

    /** fn() appelée après chaque changement. @returns {() => void} désabonnement */
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    _notify() { for (const fn of listeners) fn(); },

    _failed(err) {
      console.warn(`[BMAD] « ${name} » : écriture impossible`, err);
      store.persistent = false;
    },
  };
  return store;
}
