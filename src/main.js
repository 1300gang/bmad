// ============================================================
// main.js — point d'entrée du jeu
//
// Story A.1 :
//   - Branche le bouton "Démarrer" → demande caméra → init MindAR
//   - Affiche le HUD avec un compteur FPS
//   - Gère les erreurs (permission refusée, https requis, etc.)
// ============================================================

import { GameManager } from './core/GameManager.js';
import { TALISMAN_LIST, METALS } from './config/talismans.js';

// --- Récupère les éléments du DOM (déclarés dans index.html) ---
const overlay     = document.getElementById('overlay');
const overlayMsg  = document.getElementById('overlay-msg');
const startBtn    = document.getElementById('start-btn');
const errorMsg    = document.getElementById('error-msg');
const hud         = document.getElementById('hud');
const hudStatus   = document.getElementById('hud-status');
const hudFps      = document.getElementById('hud-fps');
const arContainer = document.getElementById('ar-container');

// --- Crée le GameManager (n'initialise pas encore la caméra) ---
const game = new GameManager({
  container: arContainer,
  onStatus: (msg) => { if (hudStatus) hudStatus.textContent = msg; },
});

// --- Bouton Démarrer : déclenche le flow complet ---
// Déverrouillage audio iOS au premier geste utilisateur
startBtn.addEventListener('click', () => game.audio.unlock(), { once: true });

startBtn.addEventListener('click', async () => {
  startBtn.disabled = true;
  errorMsg.classList.add('hidden');
  overlayMsg.textContent = 'Initialisation…';

  try {
    await game.init();
    await game.start();

    // Tout va bien : on cache l'overlay et on affiche le HUD
    overlay.classList.add('hidden');
    hud.classList.remove('hidden');

    startFpsCounter();
    setupCalibrationPanel();
    setupPositioningPanel();
    setupTalismanUI();
    setupOrganUI();
    setupHUD();
  } catch (err) {
    console.error('[BMAD] Erreur au démarrage :', err);
    startBtn.disabled = false;

    // Messages d'erreur lisibles
    if (err?.name === 'NotAllowedError') {
      showError(
        "Permission caméra refusée. Autorise-la dans les réglages " +
        "du navigateur puis recharge la page."
      );
    } else if (err?.name === 'NotFoundError') {
      showError("Aucune caméra détectée sur cet appareil.");
    } else if (location.protocol === 'http:' && location.hostname !== 'localhost') {
      showError(
        "La caméra nécessite HTTPS (ou localhost). " +
        "Lance le serveur en localhost ou via HTTPS."
      );
    } else {
      const detail = err?.message || err?.name || String(err) || 'inconnue';
      showError(`Erreur au démarrage : ${detail}. Ouvre la console pour plus de détails.`);
    }
  }
});

// --- Gestion d'erreur générique ---
function showError(message) {
  errorMsg.textContent = message;
  errorMsg.classList.remove('hidden');
}

// --- Compteur FPS simple (lissé sur 1s) ---
function startFpsCounter() {
  let frames = 0;
  let lastTime = performance.now();

  function tick() {
    frames++;
    const now = performance.now();
    if (now - lastTime >= 1000) {
      hudFps.textContent = `${frames} fps`;
      frames = 0;
      lastTime = now;
    }
    requestAnimationFrame(tick);
  }
  tick();
}

// --- Panneau de positionnement XYZ (spawn points + organes) ---
function setupPositioningPanel() {
  const panel   = document.getElementById('pos-panel');
  const select  = document.getElementById('pos-select');
  const xSlider = document.getElementById('pos-x');
  const ySlider = document.getElementById('pos-y');
  const zSlider = document.getElementById('pos-z');
  const xNum    = document.getElementById('pos-x-num');
  const yNum    = document.getElementById('pos-y-num');
  const zNum    = document.getElementById('pos-z-num');
  const copyBtn = document.getElementById('pos-copy');

  let points = [];
  let currentMesh = null;

  // Sync visibilité avec mode debug
  const syncVisibility = () => {
    panel.classList.toggle('hidden', !game.debug);
    if (game.debug && points.length === 0) {
      // Premier chargement : remplie le sélecteur
      points = game.getDebugPoints();
      select.innerHTML = '';
      points.forEach((p, i) => {
        const opt = document.createElement('option');
        opt.value = i;
        opt.textContent = p.label;
        select.appendChild(opt);
      });
      selectPoint(0);
    }
  };
  syncVisibility();
  window.addEventListener('keydown', (e) => {
    if (e.key === 'd' || e.key === 'D') setTimeout(syncVisibility, 50);
  });

  // Sélection d'un point dans la liste
  function selectPoint(idx) {
    currentMesh = points[idx]?.mesh;
    if (!currentMesh) return;
    const p = currentMesh.position;
    [xSlider, xNum].forEach(el => el.value = p.x.toFixed(3));
    [ySlider, yNum].forEach(el => el.value = p.y.toFixed(3));
    [zSlider, zNum].forEach(el => el.value = p.z.toFixed(3));
  }
  select.addEventListener('change', () => selectPoint(parseInt(select.value)));

  // Mise à jour live
  function applyPos(axis, src) {
    if (!currentMesh) return;
    const v = parseFloat(src.value);
    if (isNaN(v)) return;
    // Sync slider ↔ number
    if (axis === 'x') { xSlider.value = v; xNum.value = v; }
    if (axis === 'y') { ySlider.value = v; yNum.value = v; }
    if (axis === 'z') { zSlider.value = v; zNum.value = v; }
    game.setDebugPointPos(currentMesh,
      parseFloat(xNum.value), parseFloat(yNum.value), parseFloat(zNum.value));
  }
  xSlider.addEventListener('input', () => applyPos('x', xSlider));
  ySlider.addEventListener('input', () => applyPos('y', ySlider));
  zSlider.addEventListener('input', () => applyPos('z', zSlider));
  xNum.addEventListener('input', () => applyPos('x', xNum));
  yNum.addEventListener('input', () => applyPos('y', yNum));
  zNum.addEventListener('input', () => applyPos('z', zNum));

  // Export JSON
  copyBtn.addEventListener('click', async () => {
    const data = game.exportDebugPositions();
    const json = JSON.stringify(data, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      copyBtn.textContent = '✓ Copié !';
    } catch {
      console.log('[BMAD] Positions JSON :\n' + json);
      copyBtn.textContent = '→ console';
    }
    setTimeout(() => { copyBtn.textContent = 'Copier tous les JSON'; }, 2000);
  });
}

// --- Panneau de calibrage HeadOccluder (live, sans reload) ---
// Le panneau est visible uniquement en mode debug (touche D).
function setupCalibrationPanel() {
  const panel        = document.getElementById('calibration-panel');
  const scaleInput   = document.getElementById('cal-scale');     // slider
  const scaleNum     = document.getElementById('cal-scale-num'); // input number (saisie précise)
  const offsetYInput = document.getElementById('cal-offset-y');
  const offsetYVal   = document.getElementById('cal-offset-y-val');
  const offsetZInput = document.getElementById('cal-offset-z');
  const offsetZVal   = document.getElementById('cal-offset-z-val');
  const copyBtn      = document.getElementById('cal-copy');

  // Synchronise visibilité du panneau avec le mode debug du game
  // (toggle par la touche D, géré dans GameManager)
  const syncVisibility = () => {
    panel.classList.toggle('hidden', !game.debug);
  };
  syncVisibility();
  // Re-check après chaque appui sur D (le toggle est asynchrone)
  window.addEventListener('keydown', (e) => {
    if (e.key === 'd' || e.key === 'D') setTimeout(syncVisibility, 50);
  });

  // Mise à jour live (sans toucher à scaleSource pour éviter une boucle)
  const apply = (scaleSource) => {
    const s = parseFloat(scaleSource.value);
    const y = parseFloat(offsetYInput.value);
    const z = parseFloat(offsetZInput.value);
    if (!isNaN(s)) {
      // Sync l'autre champ scale (slider <-> number) sans déclencher event
      if (scaleSource === scaleInput) scaleNum.value = s;
      else if (s >= parseFloat(scaleInput.min) && s <= parseFloat(scaleInput.max)) {
        scaleInput.value = s;
      }
      game.setHeadScale(s);
    }
    offsetYVal.textContent = y.toFixed(3);
    offsetZVal.textContent = z.toFixed(3);
    game.setHeadOffset(y, z);
  };
  scaleInput.addEventListener('input',  () => apply(scaleInput));
  scaleNum.addEventListener('input',    () => apply(scaleNum));
  offsetYInput.addEventListener('input', () => apply(scaleInput));
  offsetZInput.addEventListener('input', () => apply(scaleInput));

  // Bouton "Copier" : recopie les valeurs en presse-papier au format JS prêt à coller
  copyBtn.addEventListener('click', async () => {
    const cal = game.getHeadCalibration();
    const code =
      `this.headOccluder.scale.setScalar(${cal.scale.toFixed(3)});\n` +
      `this.headOccluder.position.set(0, ${cal.offsetY.toFixed(3)}, ${cal.offsetZ.toFixed(3)});`;
    try {
      await navigator.clipboard.writeText(code);
      copyBtn.textContent = '✓ Copié !';
      setTimeout(() => { copyBtn.textContent = 'Copier les valeurs'; }, 1500);
    } catch {
      // clipboard peut être bloqué : fallback console
      console.log('[BMAD] Calibration à coller dans GameManager.js init() :\n' + code);
      copyBtn.textContent = '→ console';
      setTimeout(() => { copyBtn.textContent = 'Copier les valeurs'; }, 1500);
    }
  });
}

// --- UI des talismans (C.1, E.3) ---

const hex = (c) => '#' + c.toString(16).padStart(6, '0');

/** Petite icône SVG du bijou (même forme et mêmes couleurs que sur le visage). */
function talismanIcon(def) {
  const m = METALS[def.look.metal] ?? METALS.gold;
  const fill = hex(m.fill), rim = hex(m.rim), pearl = hex(def.fxColor);
  const st = `fill="${fill}" stroke="${rim}" stroke-width="1.6" stroke-linejoin="round"`;
  let body = '';
  switch (def.look.shape) {
    case 'thorn':
      body = `<path ${st} d="M12 1.5 L14.6 9.4 L22.5 12 L14.6 14.6 L12 22.5 L9.4 14.6 L1.5 12 L9.4 9.4 Z"/>`;
      break;
    case 'ripple':
      body = `<circle cx="12" cy="12" r="9.2" fill="none" stroke="${rim}" stroke-width="4"/><circle cx="12" cy="12" r="9.2" fill="none" stroke="${fill}" stroke-width="2.2"/>`
           + `<circle cx="12" cy="12" r="5" fill="none" stroke="${rim}" stroke-width="3.4"/><circle cx="12" cy="12" r="5" fill="none" stroke="${fill}" stroke-width="1.8"/>`;
      break;
    case 'fan':
      body = [-2, -1, 0, 1, 2].map(i => `<path ${st} transform="rotate(${i * 24} 12 18)" d="M11.2 18 L10.6 5 Q12 2.6 13.4 5 L12.8 18 Z"/>`).join('');
      break;
    case 'aegis':
      body = `<path ${st} d="M4 4.2 Q12 3 20 4.2 L20 11 Q19.4 17.4 12 21.6 Q4.6 17.4 4 11 Z"/><path fill="none" stroke="${rim}" stroke-width="1.2" d="M7.2 7 Q12 6.3 16.8 7 L16.8 11 Q16.4 15 12 17.7 Q7.6 15 7.2 11 Z"/>`;
      break;
  }
  return `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">${body}<circle cx="12" cy="12" r="2.4" fill="${pearl}" stroke="${rim}" stroke-width="0.8"/></svg>`;
}

function setupTalismanUI() {
  const bar            = document.getElementById('tower-bar');
  const placementBar   = document.getElementById('placement-bar');
  const placementHint  = document.getElementById('placement-hint');
  const cancelBtn      = document.getElementById('placement-cancel');
  const confirmBtn     = document.getElementById('placement-confirm');
  const goldDisplay    = document.getElementById('hud-gold');

  // Boutons générés depuis la config : coûts toujours à jour avec le preset de balance.js
  bar.innerHTML = TALISMAN_LIST.map(def => `
    <button class="tower-btn" data-type="${def.id}" title="${def.label} : ${def.verb}">
      <span class="tower-btn-icon">${talismanIcon(def)}</span>
      <span class="tower-btn-name">${def.label}</span>
      <span class="tower-btn-verb">${def.verb}</span>
      <span class="tower-btn-cost">${def.cost}g</span>
    </button>`).join('');
  const btns = bar.querySelectorAll('.tower-btn');

  let currentHint = '';
  const setHint = (text) => { currentHint = text; placementHint.textContent = text; };

  function refreshGold(gold = game.getGold()) {
    goldDisplay.textContent = `💰 ${gold}g`;
    btns.forEach(btn => { btn.disabled = !game.canAfford(btn.dataset.type); });
  }
  refreshGold();
  game.onGoldChange = refreshGold;

  // --- Mode placement actif/inactif ---
  game.onPlacementModeChange = ({ active, type }) => {
    bar.classList.toggle('hidden', active);
    placementBar.classList.toggle('hidden', !active);
    if (active && type) setHint(`${type.label} (${type.verb}) — touche ton visage`);
    btns.forEach(btn => btn.classList.remove('selected'));
  };

  // --- Aperçu : pour l'Égide, les organes protégés depuis cet emplacement ---
  game.onPlacementPreview = ({ type, coveredLabels }) => {
    if (type.id !== 'PROTECT') return;
    setHint(coveredLabels.length
      ? `${type.label} — protège : ${coveredLabels.join(', ')}`
      : `${type.label} — aucun organe à portée ici`);
  };

  // --- Échec de placement ---
  game.onPlacementFailed = ({ reason }) => {
    placementHint.textContent = reason === 'not_enough_gold' ? 'Pas assez d\'or !' : 'Emplacement invalide';
    setTimeout(() => {
      if (game.placementMode) placementHint.textContent = currentHint;
    }, 1500);
  };

  // --- Choix d'un talisman ---
  btns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      btns.forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      game.enterTalismanPlacement(btn.dataset.type);
    });
  });

  cancelBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.cancelTalismanPlacement();
  });

  confirmBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.confirmTalismanPlacement();
    refreshGold();
  });

  // --- Tap sur le visage (AR canvas) : sélectionne l'emplacement le plus proche ---
  // Le HUD est pointer-events:none, donc les taps passent vers arContainer.
  arContainer.addEventListener('pointerdown', (e) => {
    if (!game.placementMode) return;
    game.handlePlacementTap(e.clientX, e.clientY);
  });
}

// --- Barres de vie des organes + Game Over (C.3) ---
function setupOrganUI() {
  const gameOverEl  = document.getElementById('game-over');
  const gameOverMsg = document.getElementById('game-over-msg');
  const restartBtn  = document.getElementById('restart-btn');

  // Récupère les éléments de chaque organe (fill-bar, wrap, icône)
  const fills    = {};
  const barWraps = {};
  const icons    = {};
  const shields  = {};
  ['LEFT_EYE', 'RIGHT_EYE', 'NOSE', 'MOUTH'].forEach(id => {
    fills[id]    = document.getElementById('hp-'   + id);
    barWraps[id] = document.getElementById('bar-'  + id);
    icons[id]    = document.getElementById('icon-' + id);
    // E.3 : fine barre de bouclier (Égide) sous la barre de vie
    const sh = document.createElement('div');
    sh.className = 'shield-bar hidden';
    sh.innerHTML = '<div class="shield-bar-fill"></div>';
    barWraps[id]?.after(sh);
    shields[id] = sh;
  });

  /** Met à jour les 4 barres de vie (et de bouclier) */
  function updateBars(organs) {
    for (const [id, { hp, maxHp, shield = 0, shieldMax = 0 }] of Object.entries(organs)) {
      const fill = fills[id];
      if (!fill) continue;
      const sh = shields[id];
      sh.classList.toggle('hidden', !(shieldMax > 0));
      if (shieldMax > 0) sh.firstChild.style.width = (100 * shield / shieldMax) + '%';
      const pct = Math.max(0, hp / maxHp) * 100;
      fill.style.width = pct + '%';
      // E.1 : organe éteint → icône grisée (la partie continue)
      icons[id]?.classList.toggle('organ-icon-dead', hp <= 0);
      if (pct > 60)      fill.style.backgroundColor = '#00e060';
      else if (pct > 30) fill.style.backgroundColor = '#ff9900';
      else               fill.style.backgroundColor = '#ff3030';
    }
  }

  const flashOverlay     = document.getElementById('flash-overlay');

  // ---- Helpers de feedback visuel (juice) ----

  /** Lueur rouge pulsée sur la barre de l'organe touché. */
  function flashOrganBar(id) {
    const wrap = barWraps[id];
    if (!wrap) return;
    wrap.classList.remove('hp-bar-hitting');
    void wrap.offsetWidth; // force reflow pour relancer l'animation
    wrap.classList.add('hp-bar-hitting');
    wrap.addEventListener('animationend', () => wrap.classList.remove('hp-bar-hitting'), { once: true });
  }

  /** Pulse + lueur rouge sur l'icône emoji de l'organe. */
  function flashOrganIcon(id) {
    const icon = icons[id];
    if (!icon) return;
    icon.classList.remove('organ-icon-hitting');
    void icon.offsetWidth;
    icon.classList.add('organ-icon-hitting');
    icon.addEventListener('animationend', () => icon.classList.remove('organ-icon-hitting'), { once: true });
  }

  /** Éclat rouge très rapide sur tout l'écran. */
  function flashScreen() {
    if (!flashOverlay) return;
    flashOverlay.style.transition = 'none';
    flashOverlay.style.background = 'rgba(255, 20, 0, 0.22)';
    // Double rAF pour que la transition CSS soit bien déclenchée APRÈS le reflow
    requestAnimationFrame(() => requestAnimationFrame(() => {
      flashOverlay.style.transition = 'background 0.38s ease-out';
      flashOverlay.style.background = 'transparent';
    }));
  }

  // Initialise les barres à 100 % dès que le jeu démarre
  updateBars(game.getOrgans());

  // Feedback immédiat sur coup (non throttlé) — flash visuel
  game.onOrganHit = (organId) => {
    flashOrganBar(organId);
    flashOrganIcon(organId);
    flashScreen();
  };

  // Mise à jour pendant le jeu (throttlée dans GameManager ~10×/s)
  // (E.4 : les malus des yeux, de la bouche et du nez sont gérés par OrganFxSystem)
  game.onOrganHealthChange = (organs) => updateBars(organs);

  // Game Over (E.1) — seulement quand tous les organes sont détruits
  game.onGameOver = (deadLabels) => {
    const order = deadLabels.length > 1
      ? `${deadLabels.slice(0, -1).join(', ')}, puis ${deadLabels.at(-1)}`
      : (deadLabels[0] ?? '');
    gameOverMsg.textContent = `Tous tes organes ont été détruits : ${order}.`;
    gameOverEl.classList.remove('hidden');
  };

  // Bouton Rejouer → rechargement simple
  restartBtn.addEventListener('click', () => location.reload());
}

// --- HUD principal (D.2) — pause, mute, toasts, vague ---
function setupHUD() {
  const hudWave        = document.getElementById('hud-wave');
  const pauseBtn       = document.getElementById('btn-pause');
  const muteBtn        = document.getElementById('btn-mute');
  const toastContainer = document.getElementById('toast-container');

  // Vague courante (valeur initiale ; sera mise à jour si onWaveChange est câblé plus tard)
  if (hudWave) hudWave.textContent = `Vague ${game.waveNumber}`;

  // ---- Slider vitesse ennemis ----
  const speedSlider = document.getElementById('speed-slider');
  speedSlider.addEventListener('input', () => {
    game.setEnemySpeed(parseFloat(speedSlider.value));
  });

  // ---- Bouton Pause / Reprise ----
  pauseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (game.paused) {
      game.resume();
      pauseBtn.textContent = '⏸';
    } else {
      game.pause();
      pauseBtn.textContent = '▶';
    }
  });

  // ---- E.0 : bouton debug routes + normales (utilisable sur téléphone) ----
  const debugRoutesBtn = document.getElementById('btn-debug-routes');
  debugRoutesBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const on = game.toggleRouteDebug();
    debugRoutesBtn.classList.toggle('hud-btn-active', on);
  });

  // ---- Rendu des maux rampants : face caméra (actif) / à plat ----
  const drawingStyleBtn = document.getElementById('btn-drawing-style');
  const syncDrawingStyleBtn = () =>
    drawingStyleBtn?.classList.toggle('hud-btn-active', game.drawingStyle === 'billboard');
  syncDrawingStyleBtn();
  drawingStyleBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    game.toggleDrawingStyle();
    syncDrawingStyleBtn();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'b' || e.key === 'B') syncDrawingStyleBtn(); // la touche B est gérée par GameManager
  });

  // ---- Bouton Mute / Son ----
  muteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const muted = game.audio.toggleMute();
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  // ---- Système de toasts ----
  /**
   * Affiche un toast centré sous la barre supérieure.
   * @param {string} text   Texte du message.
   * @param {string} type   'success' | 'error' | 'gold' | 'warn' | 'info'
   */
  game.onToast = (text, type = 'info') => {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.textContent = text;
    toastContainer.appendChild(toast);

    // Après 2 s : animation de sortie puis suppression
    setTimeout(() => {
      toast.classList.add('removing');
      // Suppression après l'animation (0.25 s) + fallback au cas où animationend ne fire pas
      const cleanup = () => { if (toast.parentNode) toast.remove(); };
      toast.addEventListener('animationend', cleanup, { once: true });
      setTimeout(cleanup, 400);
    }, 2000);
  };
}

// --- Stop propre quand on quitte la page (libère la caméra) ---
window.addEventListener('beforeunload', () => {
  game.stop().catch(() => {});
});
