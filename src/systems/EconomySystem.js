// ============================================================
// EconomySystem — gold + HP des organes vitaux (C.3)
//
// organs est initialisé par GameManager depuis ORGAN_LIST,
// ce qui permet d'utiliser les mêmes IDs que les anchors MindAR.
// ============================================================

export class EconomySystem {
  constructor({ startingGold = 200 } = {}) {
    this.gold   = startingGold;
    /** @type {{ [id: string]: { hp: number, maxHp: number } }} */
    this.organs = {}; // peuplé par GameManager.init() via ORGAN_LIST
  }

  spend(amount) {
    if (this.gold < amount) return false;
    this.gold -= amount;
    return true;
  }

  reward(amount) {
    this.gold += amount;
  }

  /**
   * Inflige des dégâts à un organe.
   * @returns {boolean} true si l'organe vient de passer à 0 HP
   */
  damageOrgan(organId, amount) {
    const o = this.organs[organId];
    if (!o || o.hp <= 0) return false;
    const wasDead = o.hp <= 0;
    o.hp = Math.max(0, o.hp - amount);
    return !wasDead && o.hp <= 0; // true = vient de mourir
  }

  /** Game over si AU MOINS UN organe est à 0 HP */
  isGameOver() {
    return Object.values(this.organs).some(o => o.hp <= 0);
  }
}
