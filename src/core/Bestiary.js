// ============================================================
// Bestiary — les maux créés par le joueur, gardés sur l'appareil (F.0)
//
// IndexedDB : base `ftd`, magasin `maux` (clé = id du mal).
// Une copie en mémoire sert toutes les lectures (synchrones : le jeu
// demande un mal au moment de le faire apparaître) ; les écritures
// partent en arrière-plan.
//
// Si IndexedDB est indisponible (navigation privée, stockage bloqué),
// le bestiaire marche en mémoire jusqu'au rechargement (`persistent = false`).
// ============================================================

const DB_NAME  = 'ftd';
const DB_STORE = 'maux';

/** id → mal du bestiaire */
const maux = new Map();
let db = null;
let loaded = false;

/** @type {Set<() => void>} appelés après chaque changement */
const listeners = new Set();

function openDb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) { reject(new Error('IndexedDB absent')); return; }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DB_STORE)) {
        req.result.createObjectStore(DB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror   = () => reject(req.error);
    req.onblocked = () => reject(new Error('IndexedDB bloquée'));
  });
}

function tx(mode, fn) {
  if (!db) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const t = db.transaction(DB_STORE, mode);
    const result = fn(t.objectStore(DB_STORE));
    t.oncomplete = () => resolve(result?.result);
    t.onerror    = () => reject(t.error);
    t.onabort    = () => reject(t.error);
  });
}

/** Identifiant court et unique, lisible dans un niveau (« m-lq3k9z-4f2a »). */
export function newMauId() {
  return `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export const Bestiary = {
  /** false si rien ne sera gardé après un rechargement. */
  persistent: true,

  /** Charge le bestiaire (une fois, au démarrage). Ne lève jamais d'erreur. */
  async load() {
    if (loaded) return;
    loaded = true;
    try {
      db = await openDb();
      const all = await new Promise((resolve, reject) => {
        const req = db.transaction(DB_STORE, 'readonly').objectStore(DB_STORE).getAll();
        req.onsuccess = () => resolve(req.result ?? []);
        req.onerror   = () => reject(req.error);
      });
      for (const m of all) if (m && typeof m.id === 'string') maux.set(m.id, m);
    } catch (err) {
      console.warn('[BMAD] Bestiaire en mémoire seulement :', err?.message ?? err);
      db = null;
      this.persistent = false;
    }
  },

  /** Maux du bestiaire, du plus récent au plus ancien. */
  list() {
    return [...maux.values()].sort((a, b) => (b.created ?? 0) - (a.created ?? 0));
  },

  get(id) { return maux.get(id) ?? null; },
  has(id) { return maux.has(id); },
  get size() { return maux.size; },

  /** Maux « en jeu » d'un archétype (F.5 : ils remplacent son dessin dans les niveaux). */
  inGame(archetype) {
    return this.list().filter(m => m.inGame && m.archetype === archetype);
  },

  /** Ajoute ou remplace un mal. L'écriture sur l'appareil part en arrière-plan. */
  put(mau) {
    mau.updated = Date.now();
    maux.set(mau.id, mau);
    this._notify();
    return tx('readwrite', store => store.put(mau)).catch(err => this._failed(err));
  },

  /** Ajoute plusieurs maux en une transaction. */
  putMany(list) {
    const now = Date.now();
    for (const m of list) { m.updated = now; maux.set(m.id, m); }
    this._notify();
    return tx('readwrite', store => { for (const m of list) store.put(m); }).catch(err => this._failed(err));
  },

  remove(id) {
    maux.delete(id);
    this._notify();
    return tx('readwrite', store => store.delete(id)).catch(err => this._failed(err));
  },

  /** fn() appelée après chaque changement. @returns {() => void} désabonnement */
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  _notify() { for (const fn of listeners) fn(); },

  _failed(err) {
    console.warn('[BMAD] Bestiaire : écriture impossible', err);
    this.persistent = false;
  },
};
