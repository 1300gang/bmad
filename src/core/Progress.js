// ============================================================
// Progress — progression du joueur, sauvegardée sur l'appareil (E.7)
//
// Clé `ftd.progress.v1` → { levelsWon: string[], createUnlocked, shareUnlocked }
//   - un niveau se débloque quand le précédent est gagné ;
//   - Créer se débloque à la première victoire ;
//   - Partager, quand un niveau créé par le joueur a été traversé (G.3).
//
// localStorage dans des try/catch : en navigation privée (ou stockage plein),
// le jeu marche quand même, la progression dure jusqu'au rechargement.
// `?unlock=all` dans l'adresse : tout est déverrouillé pour tester, sans rien écrire.
// ============================================================

const KEY = 'ftd.progress.v1';

const empty = () => ({ levelsWon: [], createUnlocked: false, shareUnlocked: false });

export class Progress {
  /** @param {{ unlockAll?: boolean }} [opts] */
  constructor({ unlockAll = false } = {}) {
    this.unlockAll = unlockAll;
    /** false si le stockage de l'appareil est indisponible (rien ne sera gardé). */
    this.persistent = true;
    this.data = this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return empty();
      const d = JSON.parse(raw);
      return {
        levelsWon: Array.isArray(d?.levelsWon) ? d.levelsWon.filter(id => typeof id === 'string') : [],
        createUnlocked: d?.createUnlocked === true,
        shareUnlocked:  d?.shareUnlocked === true,
      };
    } catch (err) {
      // Stockage bloqué, ou donnée illisible : on repart de zéro sans planter
      if (err?.name !== 'SyntaxError') this.persistent = false;
      return empty();
    }
  }

  _save() {
    if (this.unlockAll) return; // mode test : on ne touche pas à la vraie progression
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
      this.persistent = true;
    } catch {
      this.persistent = false;
    }
  }

  /** Ce niveau a-t-il déjà été gagné ? */
  hasWon(levelId) { return this.data.levelsWon.includes(levelId); }

  /** Nombre de niveaux gagnés parmi `levels`. */
  wonCount(levels) { return levels.filter(l => this.hasWon(l.id)).length; }

  /** Niveau jouable : le premier, ou celui dont le précédent est gagné. */
  isLevelUnlocked(levels, index) {
    if (this.unlockAll || index === 0) return true;
    const prev = levels[index - 1];
    return !!prev && this.hasWon(prev.id);
  }

  get createUnlocked() { return this.unlockAll || this.data.createUnlocked; }
  get shareUnlocked()  { return this.unlockAll || this.data.shareUnlocked; }

  /**
   * G.3 : un niveau créé par le joueur vient d'être traversé → Partager.
   * @returns {boolean} true si Partager vient de se débloquer
   */
  unlockShare() {
    if (this.data.shareUnlocked) return false;
    this.data.shareUnlocked = true;
    this._save();
    return !this.unlockAll;
  }

  /**
   * Victoire : enregistre le niveau et dit ce qui vient de se débloquer.
   * @returns {{ firstWin: boolean, create: boolean }}
   */
  recordWin(levelId) {
    const firstWin = !this.hasWon(levelId);
    if (firstWin) this.data.levelsWon.push(levelId);
    const create = !this.data.createUnlocked && !this.unlockAll;
    this.data.createUnlocked = true;
    this._save();
    return { firstWin, create };
  }
}
