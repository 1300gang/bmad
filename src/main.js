// ============================================================
// main.js — point d'entrée du jeu
//
// Story A.1 :
//   - Branche le bouton "Démarrer" → demande caméra → init MindAR
//   - Affiche le HUD avec un compteur FPS
//   - Gère les erreurs (permission refusée, https requis, etc.)
// ============================================================

import { GameManager } from './core/GameManager.js';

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
    setupTowerUI();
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

// --- UI des tours (C.1) ---
function setupTowerUI() {
  const towerBar       = document.getElementById('tower-bar');
  const placementBar   = document.getElementById('placement-bar');
  const placementHint  = document.getElementById('placement-hint');
  const cancelBtn      = document.getElementById('placement-cancel');
  const confirmBtn     = document.getElementById('placement-confirm');
  const goldDisplay    = document.getElementById('hud-gold');
  const towerBtns      = document.querySelectorAll('.tower-btn');

  // --- Mise à jour de l'or ---
  function refreshGold() {
    const g = game.getGold();
    goldDisplay.textContent = `💰 ${g}g`;
    // Grise les boutons de tour inabordables
    towerBtns.forEach(btn => {
      btn.disabled = !game.canAfford(btn.dataset.type);
    });
  }
  refreshGold();

  game.onGoldChange = (gold) => {
    goldDisplay.textContent = `💰 ${gold}g`;
    towerBtns.forEach(btn => {
      btn.disabled = !game.canAfford(btn.dataset.type);
    });
  };

  // --- Mode placement actif/inactif ---
  game.onPlacementModeChange = ({ active, type }) => {
    towerBar.classList.toggle('hidden', active);
    placementBar.classList.toggle('hidden', !active);
    if (active && type) {
      placementHint.textContent = `${type.label} — touche ton visage`;
    }
    // Réinitialise la sélection visuelle des boutons
    towerBtns.forEach(btn => btn.classList.remove('selected'));
  };

  // --- Échec de placement ---
  game.onPlacementFailed = ({ reason }) => {
    const msg = reason === 'not_enough_gold' ? 'Pas assez d\'or !' : 'Emplacement invalide';
    placementHint.textContent = msg;
    setTimeout(() => {
      if (game.towerSystem?.placementMode) {
        placementHint.textContent = `${game.towerSystem._selectedType?.label} — touche ton visage`;
      }
    }, 1500);
  };

  // --- Boutons de sélection de tour ---
  towerBtns.forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const typeId = btn.dataset.type;
      towerBtns.forEach(b => b.classList.remove('selected'));
      btn.classList.add('selected');
      game.enterTowerPlacement(typeId);
    });
  });

  // --- Bouton Annuler ---
  cancelBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.cancelTowerPlacement();
  });

  // --- Bouton Placer ---
  confirmBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.confirmTowerPlacement();
    refreshGold();
  });

  // --- Tap sur le visage (AR canvas) : sélectionne le slot le plus proche ---
  // Le HUD est pointer-events:none, donc les taps passent vers arContainer.
  // On filtre les touches qui viennent des boutons UI (pointer-events:auto).
  arContainer.addEventListener('pointerdown', (e) => {
    if (!game.towerSystem?.placementMode) return;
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
  ['LEFT_EYE', 'RIGHT_EYE', 'NOSE', 'MOUTH'].forEach(id => {
    fills[id]    = document.getElementById('hp-'   + id);
    barWraps[id] = document.getElementById('bar-'  + id);
    icons[id]    = document.getElementById('icon-' + id);
  });

  /** Met à jour les 4 barres de vie en fonction des HP courants */
  function updateBars(organs) {
    for (const [id, { hp, maxHp }] of Object.entries(organs)) {
      const fill = fills[id];
      if (!fill) continue;
      const pct = Math.max(0, hp / maxHp) * 100;
      fill.style.width = pct + '%';
      if (pct > 60)      fill.style.backgroundColor = '#00e060';
      else if (pct > 30) fill.style.backgroundColor = '#ff9900';
      else               fill.style.backgroundColor = '#ff3030';
    }
  }

  const blindnessOverlay = document.getElementById('blindness-overlay');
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

  /**
   * Met à jour l'overlay de cécité (vignette + blur) selon les HP des yeux.
   * @param {number} eyePct  0.0 (aveugle) → 1.0 (parfait)
   */
  function updateBlindness(eyePct) {
    if (eyePct >= 0.76) {
      // Aucun effet — yeux en bonne santé
      blindnessOverlay.style.background = 'transparent';
      blindnessOverlay.style.backdropFilter = 'none';
      blindnessOverlay.style.webkitBackdropFilter = 'none';
      return;
    }

    // t : 0 (76 % HP) → 1 (0 % HP)
    const t = 1 - eyePct / 0.76;

    if (eyePct <= 0) {
      // Cécité totale — teinte rouge + max blur
      blindnessOverlay.style.background = 'rgba(90, 0, 0, 0.45)';
      blindnessOverlay.style.backdropFilter = 'blur(12px)';
      blindnessOverlay.style.webkitBackdropFilter = 'blur(12px)';
      return;
    }

    // Vignette : gradient radial, de transparent au centre vers noir sur les bords
    const edgeOpacity = (t * 0.85).toFixed(2);
    const centerDark  = (Math.max(0, t - 0.5) * 0.4).toFixed(2);
    const blurPx      = (t * 9).toFixed(1);

    blindnessOverlay.style.background =
      `radial-gradient(ellipse at center,
        rgba(0,0,0,${centerDark}) 0%,
        rgba(0,0,0,${edgeOpacity}) 100%)`;
    blindnessOverlay.style.backdropFilter        = `blur(${blurPx}px)`;
    blindnessOverlay.style.webkitBackdropFilter  = `blur(${blurPx}px)`;
  }

  // Initialise les barres à 100 % dès que le jeu démarre
  updateBars(game.getOrgans());
  updateBlindness(1.0);

  // Feedback immédiat sur coup (non throttlé) — flash visuel
  game.onOrganHit = (organId) => {
    flashOrganBar(organId);
    flashOrganIcon(organId);
    flashScreen();
  };

  // Mise à jour pendant le jeu (throttlée dans GameManager ~10×/s)
  game.onOrganHealthChange = (organs) => {
    updateBars(organs);

    // Calcule la santé moyenne des deux yeux
    const lPct = (organs.LEFT_EYE?.hp  ?? 30) / (organs.LEFT_EYE?.maxHp  ?? 30);
    const rPct = (organs.RIGHT_EYE?.hp ?? 30) / (organs.RIGHT_EYE?.maxHp ?? 30);
    updateBlindness((lPct + rPct) / 2);
  };

  // Game Over
  game.onGameOver = (organLabel) => {
    gameOverMsg.textContent = `${organLabel} a été détruit — la partie est terminée.`;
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
