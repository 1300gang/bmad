// ============================================================
// EconomySystem — gold + HP des organes vitaux (C.3)
//
// organs est initialisé par GameManager depuis ORGAN_LIST,
// ce qui permet d'utiliser les mêmes IDs que les anchors MindAR.
//
// E.3 : bouclier par organe (Égide). Le bouclier absorbe les dégâts
// AVANT les PV et se recharge après `regenDelay` s sans coup.
// La source (règles de l'Égide la plus forte qui couvre l'organe) est
// fournie à chaque frame par TalismanSystem.
// ============================================================

export class EconomySystem {
  constructor({ startingGold = 200 } = {}) {
    this.gold   = startingGold;
    /** @type {{ [id: string]: { hp: number, maxHp: number, shield?: number, shieldMax?: number } }} */
    this.organs = {}; // peuplé par GameManager.init() via addOrgan()
    /** true quand un bouclier a changé depuis la dernière lecture (rafraîchir l'UI) */
    this.shieldsDirty = false;
  }

  /** Déclare un organe (PV pleins, pas de bouclier). */
  addOrgan(id, hp, maxHp = hp) {
    this.organs[id] = { hp, maxHp, shield: 0, shieldMax: 0, shieldIdle: 0, shieldSource: null };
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
   * Inflige des dégâts à un organe : le bouclier encaisse d'abord.
   * @returns {{ absorbed: number, dealt: number, shieldBroken: boolean, justDied: boolean }}
   */
  damageOrgan(organId, amount) {
    const res = { absorbed: 0, dealt: 0, shieldBroken: false, justDied: false };
    const o = this.organs[organId];
    if (!o || o.hp <= 0) return res;

    o.shieldIdle = 0; // un coup relance le délai avant recharge
    if (o.shield > 0) {
      res.absorbed = Math.min(o.shield, amount);
      o.shield -= res.absorbed;
      amount -= res.absorbed;
      res.shieldBroken = o.shield <= 0;
      this.shieldsDirty = true;
    }
    if (amount > 0) {
      res.dealt = Math.min(o.hp, amount);
      o.hp -= res.dealt;
      res.justDied = o.hp <= 0;
      if (res.justDied) this.setShieldSource(organId, null);
    }
    return res;
  }

  /**
   * E.3 : règles du bouclier de l'organe (Égide la plus forte), ou null.
   * Un nouveau bouclier arrive plein.
   * @param {{ shield: number, shieldRegen: number, regenDelay: number } | null} src
   */
  setShieldSource(organId, src) {
    const o = this.organs[organId];
    if (!o) return;
    if (!src || o.hp <= 0) {
      if (o.shieldMax > 0) this.shieldsDirty = true;
      o.shield = 0; o.shieldMax = 0; o.shieldSource = null;
      return;
    }
    if (o.shieldMax === 0) { o.shield = src.shield; o.shieldIdle = src.regenDelay; this.shieldsDirty = true; }
    if (o.shieldMax !== src.shield) this.shieldsDirty = true;
    o.shieldMax = src.shield;
    o.shield = Math.min(o.shield, o.shieldMax);
    o.shieldSource = src;
  }

  /** Recharge des boucliers après `regenDelay` s sans coup. */
  updateShields(dt) {
    for (const o of Object.values(this.organs)) {
      const src = o.shieldSource;
      if (!src || o.hp <= 0) continue;
      o.shieldIdle += dt;
      if (o.shieldIdle >= src.regenDelay && o.shield < o.shieldMax) {
        o.shield = Math.min(o.shieldMax, o.shield + src.shieldRegen * dt);
        this.shieldsDirty = true;
      }
    }
  }

  /** true si l'organe existe et a encore des HP. */
  isOrganAlive(organId) {
    return (this.organs[organId]?.hp ?? 0) > 0;
  }

  /** IDs des organes encore en vie. */
  livingOrganIds() {
    return Object.keys(this.organs).filter(id => this.isOrganAlive(id));
  }

  /** E.1 : game over seulement quand TOUS les organes sont à 0 HP. */
  isGameOver() {
    const all = Object.values(this.organs);
    return all.length > 0 && all.every(o => o.hp <= 0);
  }
}
