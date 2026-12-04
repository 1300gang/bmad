// ============================================================
// AudioSystem — sons synthétiques via Web Audio API (Story D.3)
//
// Aucun fichier MP3 requis : tout est généré par oscillateurs
// et générateurs de bruit. iOS exige un geste utilisateur avant
// de créer l'AudioContext → appeler unlock() au premier tap.
// ============================================================

export class AudioSystem {
  constructor() {
    this._ctx         = null;
    this._masterGain  = null;
    this.muted        = false;
    this.volume       = 0.5;
  }

  /** À appeler sur le premier geste utilisateur (bouton Démarrer). */
  unlock() {
    if (this._ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this._ctx = new Ctx();
    this._masterGain = this._ctx.createGain();
    this._masterGain.gain.value = this.volume;
    this._masterGain.connect(this._ctx.destination);
    // Reprend si le browser l'a mis en attente
    if (this._ctx.state === 'suspended') this._ctx.resume();
  }

  // -------------------------------------------------------
  // Sons des talismans (E.3) — un son par fonction
  // -------------------------------------------------------

  /** Épine : tir — petit pincement clair */
  playAttack() {
    this._tone({ freq: 1180, type: 'triangle', attack: 0.003, sustain: 0.03, release: 0.06, gain: 0.16, freqEnd: 820 });
  }

  /** Ancre : un mau entre dans l'aura — ondulation grave et lente */
  playSlow() {
    this._tone({ freq: 210, type: 'sine', attack: 0.06, sustain: 0.18, release: 0.3, gain: 0.2, freqEnd: 120 });
    this._tone({ freq: 315, type: 'sine', attack: 0.08, sustain: 0.12, release: 0.3, gain: 0.08, freqEnd: 180 });
  }

  /** Éventail : impulsion — souffle qui part */
  playPush() {
    this._noise({ duration: 0.22, filterFreq: 1400, gain: 0.22 });
    this._tone({ freq: 160, type: 'sine', attack: 0.005, sustain: 0.05, release: 0.15, gain: 0.2, freqEnd: 420 });
  }

  /** Égide : le bouclier encaisse — tintement de verre */
  playShieldHit() {
    this._tone({ freq: 1568, type: 'sine', attack: 0.002, sustain: 0.02, release: 0.18, gain: 0.12 });
    this._tone({ freq: 2093, type: 'sine', attack: 0.002, sustain: 0.01, release: 0.14, gain: 0.06 });
  }

  /** Égide : le bouclier cède — éclat qui retombe */
  playShieldBreak() {
    this._noise({ duration: 0.25, filterFreq: 4200, gain: 0.18 });
    this._tone({ freq: 980, type: 'triangle', attack: 0.002, sustain: 0.05, release: 0.25, gain: 0.14, freqEnd: 260 });
  }

  // -------------------------------------------------------
  // Sons de gameplay
  // -------------------------------------------------------

  playEnemyDeath() {
    this._noise({ duration: 0.18, filterFreq: 800,  gain: 0.25 });
    this._tone({ freq: 200, type: 'sine',     attack: 0.005, sustain: 0.05, release: 0.12, gain: 0.15, freqEnd: 60 });
  }

  playOrganHit() {
    // Alerte urgente — grave + dissonant
    this._tone({ freq: 220, type: 'sine',     attack: 0.01,  sustain: 0.15, release: 0.20, gain: 0.28, freqEnd: 180 });
    this._tone({ freq: 233, type: 'sine',     attack: 0.01,  sustain: 0.15, release: 0.20, gain: 0.14 });
  }

  playUIClick() {
    this._tone({ freq: 660, type: 'sine',     attack: 0.003, sustain: 0.015, release: 0.02, gain: 0.12 });
  }

  playTalismanPlaced() {
    // Petit fanfare ascendant
    this._tone({ freq: 440, type: 'sine',     attack: 0.005, sustain: 0.06, release: 0.05, gain: 0.15 });
    this._tone({ freq: 550, type: 'sine',     attack: 0.005, sustain: 0.06, release: 0.05, gain: 0.15, delay: 0.07 });
    this._tone({ freq: 660, type: 'sine',     attack: 0.005, sustain: 0.08, release: 0.06, gain: 0.18, delay: 0.14 });
  }

  playGameOver() {
    this._tone({ freq: 300, type: 'sawtooth', attack: 0.02,  sustain: 0.20, release: 0.40, gain: 0.30, freqEnd: 80 });
    this._noise({ duration: 0.5, filterFreq: 300, gain: 0.20 });
  }

  // -------------------------------------------------------
  // Primitives audio internes
  // -------------------------------------------------------

  _tone({ freq, type = 'sine', attack = 0.01, sustain = 0.1, release = 0.1,
          gain = 0.2, freqEnd = null, delay = 0 }) {
    if (!this._ctx || this.muted) return;
    const ctx  = this._ctx;
    const now  = ctx.currentTime + delay;

    const osc  = ctx.createOscillator();
    const env  = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), now + attack + sustain + release);
    }

    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(gain * this.volume, now + attack);
    env.gain.setValueAtTime(gain * this.volume, now + attack + sustain);
    env.gain.linearRampToValueAtTime(0, now + attack + sustain + release);

    osc.connect(env);
    env.connect(this._masterGain);
    osc.start(now);
    osc.stop(now + attack + sustain + release + 0.01);
  }

  _noise({ duration = 0.1, filterFreq = 2000, gain = 0.2, delay = 0 }) {
    if (!this._ctx || this.muted) return;
    const ctx  = this._ctx;
    const now  = ctx.currentTime + delay;

    const bufLen  = Math.ceil(ctx.sampleRate * duration);
    const buffer  = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data    = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) data[i] = Math.random() * 2 - 1;

    const src    = ctx.createBufferSource();
    src.buffer   = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type  = 'lowpass';
    filter.frequency.value = filterFreq;

    const env = ctx.createGain();
    env.gain.setValueAtTime(gain * this.volume, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + duration);

    src.connect(filter);
    filter.connect(env);
    env.connect(this._masterGain);
    src.start(now);
    src.stop(now + duration + 0.01);
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this._masterGain) this._masterGain.gain.value = this.muted ? 0 : this.volume;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this._masterGain) this._masterGain.gain.value = this.muted ? 0 : this.volume;
    return this.muted;
  }
}
