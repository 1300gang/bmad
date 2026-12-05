// ============================================================
// main.js — point d'entrée du jeu
//
// Story A.1 :
//   - Branche le bouton "Démarrer" → demande caméra → init MindAR
//   - Affiche le HUD avec un compteur FPS
//   - Gère les erreurs (permission refusée, https requis, etc.)
// Story E.5 :
//   - Choix du niveau (un bouton par niveau, ?level=… le présélectionne)
//   - Récit, préparation (« Lancer la vague »), victoire
// Story E.6 :
//   - Jauge du Souffle sous la bouche, viseur au centre, retour au tir
// Phase 2 (F.0 – F.5) :
//   - Créer ouvre le bestiaire (src/ui/CreateUI.js : bestiaire, scan, fiche)
//   - dessins des maux du joueur préparés avant chaque niveau (MauLook)
//   - niveau d'essai d'un mal : hors progression, retour à sa fiche
// Phase 3 (G.0 – G.5) :
//   - Créer → Mes niveaux : éditeur (src/ui/LevelEditorUI.js)
//   - genre du niveau joué (jeu, essai, créé, reçu) : progression, fin, retour
//   - un niveau créé gagné est « traversé » et débloque Partager
//   - Partager et niveaux reçus (src/ui/ShareUI.js)
// Phase 4 (H.2, H.3) :
//   - toucher un talisman posé ouvre son fil : perles et plume (setupThreadUI)
//   - conseil dynamique pendant la préparation, facultatif (setupAdviceUI)
// ============================================================

import { GameManager } from './core/GameManager.js';
import {
  TALISMAN_LIST, TALISMANS, METALS, BEADS, FEATHERS, beadsFor, feathersFor, cordCapacity,
  itemPrice, threadBlocker, withItem, talismanRules, rulesStats,
} from './config/talismans.js';
import { advise } from './config/advice.js';
import { LEVELS, findLevel, nextLevel, levelKind } from './levels/index.js';
import { waveComposition } from './levels/levelFormat.js';
import { resolveMau, mauDrawing, mauLabel, isDefaultMau } from './config/maux.js';
import { POWER_DEFS, ORGAN_POWER } from './systems/OrganPowerSystem.js';
import { Progress } from './core/Progress.js';
import { Bestiary } from './core/Bestiary.js';
import { prepareMauLooks } from './core/MauLook.js';
import { makeTrialLevel } from './levels/trialLevel.js';
import { setupCreateUI } from './ui/CreateUI.js';
import { MyLevels, Received } from './core/LevelStores.js';
import { levelFingerprint } from './levels/fingerprint.js';
import { setupLevelEditorUI } from './ui/LevelEditorUI.js';
import { setupShareUI } from './ui/ShareUI.js';

// --- Récupère les éléments du DOM (déclarés dans index.html) ---
const overlay     = document.getElementById('overlay');
const overlayMsg  = document.getElementById('overlay-msg');
const levelList   = document.getElementById('level-list');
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

// --- E.7 : progression sauvegardée sur l'appareil (niveaux gagnés, Créer / Partager) ---
const params   = new URLSearchParams(location.search);
const progress = new Progress({ unlockAll: params.get('unlock') === 'all' });

// --- F.0 / G.0 : bestiaire, mes niveaux, niveaux reçus — chargés avant le premier affichage du menu ---
await Promise.all([Bestiary.load(), MyLevels.load(), Received.load()]);

/** Organes, dans l'ordre du HUD (icônes de la barre de vie). */
const ORGAN_ICONS = { LEFT_EYE: '👁', RIGHT_EYE: '👁', NOSE: '👃', MOUTH: '👄' };

// --- E.7 : menu — accueil (Jouer / Créer / Partager), niveaux, « bientôt » ---
const views = {
  home:     document.getElementById('menu-home'),
  levels:   document.getElementById('menu-levels'),
  create:   document.getElementById('menu-bestiary'), // F.0 : bestiaire
  scan:     document.getElementById('menu-scan'),     // F.2
  mau:      document.getElementById('menu-mau'),      // F.3 : fiche du mal
  mylevels: document.getElementById('menu-mylevels'), // G.0 : mes niveaux
  editor:   document.getElementById('menu-editor'),   // G.1 : éditeur de niveau
  send:     document.getElementById('menu-send'),     // G.4 : Partager
};
/** F.0 / G.0 : écrans longs (grille, fiche, éditeur) : panneau plus large et défilant */
const WIDE_VIEWS = new Set(['create', 'scan', 'mau', 'mylevels', 'editor']);
const playBtn    = document.getElementById('menu-play');
const createBtn  = document.getElementById('menu-create');
const shareBtn   = document.getElementById('menu-share');
const storageMsg = document.getElementById('storage-msg');
const OVERLAY_HINT = 'Choisis un niveau. La caméra sera demandée au lancement.';

/** F.0 / G.0 – G.5 : écrans de Créer et de Partager, branchés plus bas. */
let createUI = null;
let levelEditor = null;
let shareUI = null;

function showView(name) {
  for (const [key, el] of Object.entries(views)) el.classList.toggle('hidden', key !== name);
  errorMsg.classList.add('hidden');
  overlay.classList.toggle('overlay-wide', WIDE_VIEWS.has(name));
  if (name !== 'mau') createUI?.stopPreview();
  overlay.scrollTop = 0;
}

/** Accueil : état de chaque entrée (verrouillée avec sa condition, ou ouverte). */
function renderHome() {
  const won = progress.wonCount(LEVELS);
  setEntry(playBtn, false, won === 0
    ? `${LEVELS.length} niveau${LEVELS.length > 1 ? 'x' : ''}`
    : `${won} / ${LEVELS.length} niveau${won > 1 ? 'x' : ''} gagné${won > 1 ? 's' : ''}`);
  // G.0 : « 3 maux · 1 niveau »
  const made = [
    Bestiary.size && `${Bestiary.size} ${Bestiary.size > 1 ? 'maux' : 'mal'}`,
    MyLevels.size && `${MyLevels.size} niveau${MyLevels.size > 1 ? 'x' : ''}`,
  ].filter(Boolean).join(' · ');
  setEntry(createBtn, !progress.createUnlocked, progress.createUnlocked
    ? (made || 'Dessine tes maux, compose tes niveaux')
    : '🔒 Gagne un niveau pour débloquer');
  setEntry(shareBtn, !progress.shareUnlocked, progress.shareUnlocked
    ? 'Envoie tes niveaux'
    : '🔒 Termine un niveau que tu as créé pour débloquer');
  storageMsg.classList.toggle('hidden', progress.persistent);
}

function setEntry(btn, locked, sub) {
  btn.classList.toggle('menu-locked', locked);
  btn.setAttribute('aria-disabled', String(locked));
  btn.querySelector('.menu-entry-sub').textContent = sub;
}

/** Entrée verrouillée touchée : petite secousse, la condition est déjà écrite dessous. */
function nudge(btn) {
  btn.classList.remove('menu-nudge');
  void btn.offsetWidth;
  btn.classList.add('menu-nudge');
}

playBtn.addEventListener('click', () => { renderLevelList(); showView('levels'); });
createBtn.addEventListener('click', () => {
  if (!progress.createUnlocked) { nudge(createBtn); return; }
  createUI.open();
});
shareBtn.addEventListener('click', () => {
  if (!progress.shareUnlocked) { nudge(shareBtn); return; }
  shareUI.openSend();
});
// G.0 : onglets de Créer (Mes maux / Mes niveaux)
document.querySelectorAll('.create-tab').forEach(tab => tab.addEventListener('click', () => {
  if (tab.dataset.tab === 'mylevels') levelEditor.open();
  else createUI.open();
}));
document.querySelectorAll('.menu-back[data-view="home"]').forEach(btn => btn.addEventListener('click', () => {
  renderHome();
  showView('home');
}));

// --- E.5 / E.7 : liste des niveaux, débloqués un par un ---

/** Niveau mis en avant : celui de l'adresse (?level=…), puis le suivant après une victoire. */
let highlightId = findLevel(params.get('level'))?.id ?? null;

function renderLevelList() {
  levelList.replaceChildren();
  const unlockedAt = (i) => progress.isLevelUnlocked(LEVELS, i);
  // Sinon : le premier niveau débloqué pas encore gagné
  let hi = LEVELS.findIndex((l, i) => l.id === highlightId && unlockedAt(i));
  if (hi < 0) hi = LEVELS.findIndex((l, i) => unlockedAt(i) && !progress.hasWon(l.id));
  if (hi < 0) hi = 0;

  LEVELS.forEach((level, i) => {
    const unlocked = unlockedAt(i);
    const won = progress.hasWon(level.id);
    const btn = document.createElement('button');
    btn.className = 'level-btn'
      + (i === hi ? ' level-btn-selected' : '')
      + (won ? ' level-btn-won' : '')
      + (unlocked ? '' : ' level-btn-locked');
    btn.innerHTML = '<span class="level-num"></span><span class="level-title"></span><span class="level-meta"></span>';
    // textContent : un niveau partagé (phase 3) ne doit jamais injecter de HTML
    btn.querySelector('.level-num').textContent = won ? '✓' : unlocked ? String(i + 1) : '🔒';
    btn.querySelector('.level-title').textContent = level.title;
    btn.querySelector('.level-meta').textContent = unlocked
      ? `${level.waves.length} vague${level.waves.length > 1 ? 's' : ''}`
      : `Gagne « ${LEVELS[i - 1].title} »`;
    btn.disabled = !unlocked;
    btn.addEventListener('click', () => startLevel(level));
    levelList.appendChild(btn);
  });
  shareUI?.renderReceived(); // G.5
}

// --- F.0 – F.5 : Créer (bestiaire, scan, fiche, essai) ---
/** Mal en cours d'essai : on revient sur sa fiche après la partie. */
let trialMauId = null;
createUI = setupCreateUI({
  showView,
  onTry: (mau) => { trialMauId = mau.id; return startLevel(makeTrialLevel(mau)); },
});

// --- G.0 – G.5 : Créer → Mes niveaux, Partager, niveaux reçus ---
levelEditor = setupLevelEditorUI({
  showView,
  onPlay: (level) => startLevel(level),
  onSend: (id) => shareUI.sendFromEditor(id),
});
shareUI = setupShareUI({
  showView,
  showLevels: () => { renderLevelList(); showView('levels'); },
  onPlayReceived: (rec) => { shareUI.highlight(rec.id); return startLevel(structuredClone(rec.level)); },
  onEdit: (id) => levelEditor.openEditor(id),
});

renderHome();
renderLevelList();
showView(highlightId ? 'levels' : 'home'); // ?level=… : directement la liste des niveaux
if (LEVELS.length === 0) showError('Aucun niveau valide : voir la console.');

let starting = false;
let initDone = false;
let uiReady  = false;

/** E.7 : chaque partie de l'interface remet son état à zéro pour un nouveau niveau. */
const levelResets = [];
function resetLevelUI() { for (const reset of levelResets) reset(); }

/** Interface du jeu : écouteurs branchés une seule fois, même après un retour au menu. */
function setupUIOnce() {
  startFpsCounter();
  setupCalibrationPanel();
  setupPositioningPanel();
  setupTalismanUI();
  setupThreadUI();   // H.2
  setupAdviceUI();   // H.3
  setupThreadHint(); // H.2 : où toucher
  setupOrganUI();
  setupHUD();
  setupLevelFlow();
  setupPowerUI();
}

/**
 * F.4 / F.5 : dessins des maux du joueur (corps + appendice) prêts AVANT la
 * première vague : ceux que le niveau cite, et ceux « en jeu » qui
 * remplacent les maux par défaut.
 */
async function prepareLevelLooks(level) {
  const swap = levelKind(level) === 'campaign'; // G.1 : maux « en jeu » seulement dans les niveaux du jeu
  const list = [];
  for (const wave of level.waves) {
    for (const g of wave.spawner) {
      const mau = resolveMau(g.maux);
      if (!mau) continue;
      if (isDefaultMau(mau)) { if (swap) list.push(...Bestiary.inGame(mau.archetype)); }
      else list.push(mau);
    }
  }
  await prepareMauLooks(list);
}

/** E.7 / F.5 / G.3 : bouton de retour en fin de partie, selon le genre du niveau. */
const BACK_LABEL = {
  campaign: 'Menu',
  trial:    'Retour au bestiaire',
  mine:     'Retour à l’éditeur',
  received: 'Retour aux niveaux',
};
function syncEndButtons(level) {
  const label = BACK_LABEL[levelKind(level)];
  document.getElementById('gameover-menu').textContent = label;
  document.getElementById('victory-menu').textContent  = label;
}

/** Boutons des listes de niveaux (Jouer, reçus) pendant un lancement. */
const levelButtons = () => document.querySelectorAll('#level-list button, #received-list button');

/**
 * Lance un niveau depuis le menu : init (une fois), caméra, HUD, puis récit d'ouverture.
 * @returns {Promise<boolean>} true si le niveau a démarré
 */
async function startLevel(level) {
  if (starting) return false;
  starting = true;
  let ok = false;
  // Déverrouillage audio iOS au premier geste utilisateur
  game.audio.unlock();
  levelButtons().forEach(b => { b.disabled = true; });
  errorMsg.classList.add('hidden');
  overlayMsg.textContent = 'Initialisation…';

  try {
    if (levelKind(level) !== 'trial') trialMauId = null;
    await prepareLevelLooks(level);
    game.swapDefaults = levelKind(level) === 'campaign';
    game.setLevel(level);
    if (!initDone) { await game.init(); initDone = true; }
    await game.start();

    // Tout va bien : on cache le menu et on affiche le HUD
    overlay.classList.add('hidden');
    hud.classList.remove('hidden');
    if (!uiReady) { setupUIOnce(); uiReady = true; }
    resetLevelUI();
    syncEndButtons(level);
    game.beginLevel();
    ok = true;
  } catch (err) {
    console.error('[BMAD] Erreur au démarrage :', err);
    renderLevelList();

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
  } finally {
    starting = false;
    overlayMsg.textContent = OVERLAY_HINT;
  }
  return ok;
}

/** E.7 : rejouer ou niveau suivant, sans recharger la page ni redemander la caméra. */
async function playLevel(level) {
  await prepareLevelLooks(level); // déjà prêts en général : immédiat
  game.swapDefaults = levelKind(level) === 'campaign';
  game.switchLevel(level);
  resetLevelUI();
  syncEndButtons(level);
  game.beginLevel();
}

/**
 * E.7 : retour au menu. La caméra est coupée jusqu'au prochain niveau.
 * F.5 : après un essai, retour à la fiche du mal. G.3 : après un niveau créé,
 * retour à son éditeur. G.5 : après un niveau reçu, retour à la liste.
 */
async function backToMenu() {
  game.audio.playUIClick();
  const kind = levelKind(game.level);
  const id = game.level?.id;
  hud.classList.add('hidden');
  await game.leaveLevel();
  resetLevelUI();
  renderHome();
  renderLevelList();
  if (kind === 'trial') createUI.reopen(trialMauId);
  else if (kind === 'mine') levelEditor.reopen(id);
  else if (kind === 'received') showView('levels');
  else showView('home');
  overlay.classList.remove('hidden');
}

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
  // E.7 : nouveau niveau → or de départ, plus de mode placement
  levelResets.push(() => {
    refreshGold();
    game.onPlacementModeChange({ active: false });
  });

  // --- Mode placement actif/inactif ---
  game.onPlacementModeChange = ({ active, type }) => {
    hud.classList.toggle('hud-placing', active); // E.5 : cache la préparation de vague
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
  // H.2 : hors placement, toucher un talisman posé ouvre son fil ; ailleurs, le ferme.
  arContainer.addEventListener('pointerdown', (e) => {
    if (game.placementMode) { game.handlePlacementTap(e.clientX, e.clientY); return; }
    if (!game.pickTalismanAt(e.clientX, e.clientY) && game.selectedTalisman) game.deselectTalisman();
  });
}

// --- H.2 : le fil d'un talisman posé (perles et plume) ---

const ZONE_LABEL = { forehead: 'front', cheek: 'joue', chin: 'menton' };
const sameItem = (a, b) => !!a && !!b && a.kind === b.kind && a.id === b.id;

/** Une perle (pastille ronde, liseré sombre). */
function beadSwatch(color, size = 22) {
  return `<svg viewBox="0 0 22 22" width="${size}" height="${size}" aria-hidden="true"><circle cx="11" cy="11" r="8" fill="${hex(color)}" stroke="#241608" stroke-width="1.6"/><circle cx="8.3" cy="8.2" r="2.2" fill="#fff" opacity="0.45"/></svg>`;
}

/** Une plume vue à plat (même couleur, barres, œil du paon). */
function featherSwatch(def) {
  const { bars = null, eye = null, fork = false } = def.shape;
  const tip = fork ? 'L27 7 L24 11 L27 15' : 'Q30 11 27 11';
  let extra = '';
  if (bars != null) extra += [9, 14, 19].map(x => `<line x1="${x}" y1="6.5" x2="${x}" y2="15.5" stroke="${hex(bars)}" stroke-width="1.6"/>`).join('');
  if (eye != null) extra += `<circle cx="21" cy="11" r="3.6" fill="#d9b23a"/><circle cx="21" cy="11" r="2" fill="${hex(eye)}"/>`;
  return `<svg viewBox="0 0 32 22" width="32" height="22" aria-hidden="true">`
    + `<path d="M3 11 C7 3, 20 3, 27 7 ${tip} C20 19, 7 19, 3 11 Z" fill="${hex(def.color)}" stroke="#241608" stroke-width="1.4"/>`
    + extra + `<line x1="1" y1="11" x2="25" y2="11" stroke="#241608" stroke-width="1.1"/></svg>`;
}

/** Le cordon du fil, à l'horizontale : bijou, perles enfilées, places libres, plume. */
function cordSvg(model, cap, item) {
  const step = 24, x0 = 10, first = 34, fx = first + (cap - 1) * step + 14, y = 13;
  const W = fx + 30;
  let out = `<line x1="${x0}" y1="${y}" x2="${fx}" y2="${y}" stroke="#b08550" stroke-width="2"/>`;
  out += `<path d="M${x0} ${y - 8} L${x0 + 8} ${y} L${x0} ${y + 8} L${x0 - 8} ${y} Z" fill="#d9a441" stroke="#4a2f08" stroke-width="1.4"/>`;
  for (let i = 0; i < cap; i++) {
    const cx = first + i * step;
    const id = model.beads[i];
    if (id) out += `<circle cx="${cx}" cy="${y}" r="8" fill="${hex(BEADS[id].color)}" stroke="#241608" stroke-width="1.6"/>`;
    else if (i === model.beads.length && item?.kind === 'bead') out += `<circle class="thread-ghost" cx="${cx}" cy="${y}" r="8" fill="${hex(BEADS[item.id].color)}" stroke="#fff" stroke-width="1.2" stroke-dasharray="3 2"/>`;
    else out += `<circle cx="${cx}" cy="${y}" r="7" fill="rgba(0,0,0,0.3)" stroke="rgba(255,255,255,0.4)" stroke-width="1.2" stroke-dasharray="3 2"/>`;
  }
  const leaf = `M${fx} ${y} C${fx + 6} ${y - 9}, ${fx + 20} ${y - 8}, ${fx + 27} ${y} C${fx + 20} ${y + 8}, ${fx + 6} ${y + 9}, ${fx} ${y} Z`;
  if (model.feather) out += `<path d="${leaf}" fill="${hex(FEATHERS[model.feather].color)}" stroke="#241608" stroke-width="1.4"/>`;
  else if (item?.kind === 'feather') out += `<path class="thread-ghost" d="${leaf}" fill="${hex(FEATHERS[item.id].color)}" stroke="#fff" stroke-width="1.2" stroke-dasharray="3 2"/>`;
  else out += `<path d="${leaf}" fill="rgba(0,0,0,0.3)" stroke="rgba(255,255,255,0.4)" stroke-width="1.2" stroke-dasharray="3 2"/>`;
  return `<svg viewBox="0 0 ${W} 26" width="${W}" height="26" aria-label="Cordon : ${model.beads.length} perle(s) sur ${cap}${model.feather ? ', une plume' : ''}">${out}</svg>`;
}

/** H.3 : conseils du moment (vides si coupés). Branché par setupAdviceUI. */
let adviceOn = () => true;
function currentAdvice() {
  if (!adviceOn() || !game.currentWave || !game.talismanSystem) return [];
  return advise({
    wave:       game.currentWave,
    rest:       game.level?.waves.slice(game.waveIndex),
    waveNumber: game.waveNumber,
    talismans:  game.talismans,
    organs:     game.getOrgans(),
    coverers:   (id) => game.egidesCovering(id),
  });
}

/** Ouvre le fil d'un talisman, une perle / plume déjà choisie (conseil). Branché par setupThreadUI. */
let openThread = () => {};
/** Redessine le fil ouvert (conseils coupés / rallumés). Branché par setupThreadUI. */
let renderThread = () => {};

function setupThreadUI() {
  const panel      = document.getElementById('thread-panel');
  const iconEl     = document.getElementById('thread-icon');
  const titleEl    = document.getElementById('thread-title');
  const cordEl     = document.getElementById('thread-cord');
  const statsEl    = document.getElementById('thread-stats');
  const itemsEl    = document.getElementById('thread-items');
  const adviceEl   = document.getElementById('thread-advice');
  const confirmBtn = document.getElementById('thread-confirm');
  const closeBtn   = document.getElementById('thread-close');

  let item = null;        // perle / plume choisie (aperçu)
  let pendingItem = null; // choisie d'avance par un conseil

  function renderStats(t) {
    const before = rulesStats(t.rules);
    const after = item ? rulesStats(talismanRules(withItem(t.model, item))) : [];
    const keys = [...new Set([...before.map(x => x.key), ...after.map(x => x.key)])];
    statsEl.replaceChildren(...keys.map(key => {
      const b = before.find(x => x.key === key), a = after.find(x => x.key === key);
      const el = document.createElement('span');
      el.className = 'thread-stat';
      if (a && (!b || a.text !== b.text)) el.innerHTML = `${a.label} <span>${b ? b.text : (a.none ?? '—')} →</span> <b>${a.text}</b>`;
      else el.textContent = `${b.label} ${b.text}`;
      return el;
    }));
  }

  function render() {
    const t = game.selectedTalisman;
    if (!t) return;
    const model = t.model, core = TALISMANS[model.core], cap = cordCapacity(t.zone);
    const gold = game.getGold();
    const advice = currentAdvice().find(a => a.target === t && a.item);

    iconEl.innerHTML = talismanIcon(core);
    titleEl.textContent = core.label;
    const sub = document.createElement('small');
    sub.textContent = `${ZONE_LABEL[t.zone] ?? ''} · ${model.beads.length}/${cap} perles${model.feather ? ' · plume' : ''}`;
    titleEl.append(sub);
    cordEl.innerHTML = cordSvg(model, cap, item);
    renderStats(t);

    // Perles et plumes de ce talisman
    const scroll = itemsEl.scrollLeft;
    const list = [
      ...beadsFor(model.core).map(def => ({ it: { kind: 'bead', id: def.id }, def, effect: def.effect(model.core) })),
      ...feathersFor(model.core).map(def => ({ it: { kind: 'feather', id: def.id }, def, effect: def.effect })),
    ];
    itemsEl.replaceChildren(...list.map(({ it, def, effect }) => {
      const blocker = threadBlocker(model, t.zone, it);
      const price = itemPrice(model, it);
      const advised = sameItem(advice?.item, it);
      const btn = document.createElement('button');
      btn.className = 'thread-item'
        + (it.kind === 'feather' ? ' thread-item-feather' : '')
        + (sameItem(it, item) ? ' selected' : '')
        + (advised ? ' advised' : '');
      btn.dataset.kind = it.kind;
      btn.dataset.id = it.id;
      btn.disabled = !!blocker || (price > gold && !sameItem(it, item));
      btn.title = `${def.fullLabel} : ${effect}`;
      btn.innerHTML = `<span class="thread-item-swatch">${it.kind === 'bead' ? beadSwatch(def.color) : featherSwatch(def)}</span>`
        + '<span class="thread-item-name"></span><span class="thread-item-effect"></span><span class="thread-item-cost"></span>'
        + (advised ? '<span class="thread-item-badge" aria-label="conseillé">💡</span>' : '');
      btn.querySelector('.thread-item-name').textContent = def.label;
      btn.querySelector('.thread-item-effect').textContent = effect;
      btn.querySelector('.thread-item-cost').textContent = blocker ?? `${price}g`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        game.audio.playUIClick();
        item = sameItem(it, item) ? null : it;
        game.previewThreadItem(item);
        render();
      });
      return btn;
    }));
    itemsEl.scrollLeft = scroll;

    // H.3 : la raison du conseil, en une ligne
    adviceEl.classList.toggle('hidden', !advice);
    if (advice) adviceEl.textContent = `💡 ${advice.reason}`;

    // Bouton : « Enfiler · 40g »
    if (!item) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Choisis une perle ou une plume';
    } else {
      const blocker = threadBlocker(model, t.zone, item);
      const price = itemPrice(model, item);
      confirmBtn.disabled = !!blocker || price > gold;
      confirmBtn.textContent = blocker ? `Impossible : ${blocker}`
        : price > gold ? `Il manque ${price - gold}g`
        : `${item.kind === 'bead' ? 'Enfiler' : 'Attacher la plume'} · ${price}g`;
    }
  }

  renderThread = () => { if (game.selectedTalisman) render(); };

  openThread = (t, it = null) => {
    pendingItem = it;
    if (game.selectedTalisman === t) {
      item = pendingItem;
      pendingItem = null;
      game.previewThreadItem(item);
      render();
    } else game.selectTalisman(t);
  };

  // Ouvert / fermé (toucher un talisman, ✕, toucher ailleurs, placement, fin de partie)
  game.onTalismanSelection = (t) => {
    hud.classList.toggle('hud-threading', !!t);
    panel.classList.toggle('hidden', !t);
    item = t ? pendingItem : null;
    pendingItem = null;
    if (!t) return;
    if (item) game.previewThreadItem(item);
    itemsEl.scrollLeft = 0;
    render();
    // Objet choisi d'avance (conseil) : visible dans la rangée
    itemsEl.querySelector('.thread-item.selected')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  };

  game.onThreaded = () => { item = null; render(); refreshAdvice(); };

  // L'or change pendant une vague : prix et boutons à jour
  const prevGold = game.onGoldChange;
  game.onGoldChange = (gold) => { prevGold?.(gold); if (game.selectedTalisman) render(); };

  confirmBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (item) game.threadItem(item);
  });
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.audio.playUIClick();
    game.deselectTalisman();
  });

  levelResets.push(() => {
    item = pendingItem = null;
    hud.classList.remove('hud-threading');
    panel.classList.add('hidden');
  });
}

// --- H.2 : où toucher ? Une bulle au-dessus du dernier talisman posé, jusqu'au premier fil ouvert ---

const THREAD_LEARNED_KEY = 'ftd.thread.learned';

function setupThreadHint() {
  const hintEl = document.getElementById('thread-hint');
  let learned = false;
  try { learned = localStorage.getItem(THREAD_LEARNED_KEY) === '1'; } catch { /* stockage indisponible */ }
  let target = null;          // talisman sous la bulle (null = bulle cachée)
  const pos = { x: 0, y: 0 };

  const hide = () => {
    if (!target) return;
    target = null;
    hintEl.classList.add('hidden');
  };

  // Premier fil ouvert (toucher, bulle ou conseil) : c'est appris, la bulle ne revient plus
  const prevSelection = game.onTalismanSelection;
  game.onTalismanSelection = (t) => {
    prevSelection?.(t);
    if (!t || learned) return;
    learned = true;
    try { localStorage.setItem(THREAD_LEARNED_KEY, '1'); } catch { /* stockage indisponible */ }
    hide();
  };

  hintEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!target) return;
    game.audio.playUIClick();
    game.selectTalisman(target);
  });

  // Chaque image : suit le bijou du dernier talisman posé (préparation et vague, hors placement)
  game.onTalismanFrame = () => {
    if (learned) return;
    const list = game.talismans;
    const playing = game.phase === 'prep' || game.phase === 'wave';
    const t = playing && !game.placementMode && !game.selectedTalisman ? list[list.length - 1] ?? null : null;
    if (!t || !game.talismanScreen(t, pos)) { hide(); return; }
    if (t !== target) { target = t; hintEl.classList.remove('hidden'); }
    hintEl.style.left = pos.x.toFixed(1) + 'px';
    hintEl.style.top = pos.y.toFixed(1) + 'px';
  };

  levelResets.push(hide);
}

// --- H.3 : conseil dynamique, pendant la préparation ---

const ADVICE_OFF_KEY = 'ftd.advice.off';
/** Recalcule le conseil affiché. Branché par setupAdviceUI. */
let refreshAdvice = () => {};

function setupAdviceUI() {
  const chip     = document.getElementById('advice-chip');
  const textBtn  = document.getElementById('advice-text');
  const closeBtn = document.getElementById('advice-close');
  const toggle   = document.getElementById('btn-advice');

  let off = false;
  try { off = localStorage.getItem(ADVICE_OFF_KEY) === '1'; } catch { /* ignoré */ }
  adviceOn = () => !off;

  let shown = null;            // conseil affiché
  const dismissed = new Set(); // écartés (✕) pour la vague en cours
  let dismissedWave = -1;

  refreshAdvice = () => {
    if (game.waveIndex !== dismissedWave) { dismissed.clear(); dismissedWave = game.waveIndex; }
    shown = game.phase === 'prep' ? currentAdvice().find(a => !dismissed.has(a.key)) ?? null : null;
    chip.classList.toggle('hidden', !shown);
    if (!shown) return;
    textBtn.textContent = `💡 ${shown.text} `;
    const price = document.createElement('small');
    price.textContent = `· ${shown.price}g`;
    textBtn.append(price);
    chip.classList.toggle('advice-poor', shown.price > game.getGold());
  };

  textBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!shown) return;
    game.audio.playUIClick();
    if (shown.target) openThread(shown.target, shown.item);
    else if (shown.place) game.enterTalismanPlacement(shown.place);
  });
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    game.audio.playUIClick();
    if (shown) dismissed.add(shown.key);
    refreshAdvice();
  });

  const syncToggle = () => toggle.classList.toggle('hud-btn-active', !off);
  syncToggle();
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    off = !off;
    try { localStorage.setItem(ADVICE_OFF_KEY, off ? '1' : '0'); } catch { /* ignoré */ }
    syncToggle();
    game.onToast?.(off ? '💡 Conseils : non' : '💡 Conseils : oui', 'info');
    refreshAdvice();
    renderThread();
  });

  // Or qui change (talisman posé, perle enfilée…) : le conseil suit
  const prevGold = game.onGoldChange;
  game.onGoldChange = (gold) => { prevGold?.(gold); refreshAdvice(); };

  levelResets.push(() => { dismissed.clear(); dismissedWave = -1; refreshAdvice(); });
}

// --- Barres de vie des organes + Game Over (C.3) ---
function setupOrganUI() {
  const gameOverEl    = document.getElementById('game-over');
  const gameOverMsg   = document.getElementById('game-over-msg');
  const gameOverLevel = document.getElementById('game-over-level');
  const restartBtn    = document.getElementById('restart-btn');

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

  // Initialise les barres à 100 % dès que le jeu démarre (E.7 : et à chaque nouveau niveau)
  updateBars(game.getOrgans());
  levelResets.push(() => {
    updateBars(game.getOrgans());
    gameOverEl.classList.add('hidden');
  });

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
  game.onGameOver = (deadLabels, { level, wave, total }) => {
    const order = deadLabels.length > 1
      ? `${deadLabels.slice(0, -1).join(', ')}, puis ${deadLabels.at(-1)}`
      : (deadLabels[0] ?? '');
    gameOverMsg.textContent = `Tous tes organes ont été détruits : ${order}.`;
    gameOverLevel.textContent = `${level.title} · vague ${wave}/${total}`;
    gameOverEl.classList.remove('hidden');
  };

  // E.7 : Rejouer (sans recharger, la caméra reste allumée) ou retour au menu
  restartBtn.addEventListener('click', () => { game.audio.playUIClick(); playLevel(game.level); });
  document.getElementById('gameover-menu').addEventListener('click', () => backToMenu());
}

// --- HUD principal (D.2) — pause, mute, toasts, vague ---
function setupHUD() {
  const pauseBtn       = document.getElementById('btn-pause');
  const muteBtn        = document.getElementById('btn-mute');
  const toastContainer = document.getElementById('toast-container');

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

  // ---- E.7 : nouveau niveau → pas en pause, vitesse du curseur, plus de toasts ----
  levelResets.push(() => {
    pauseBtn.textContent = '⏸';
    game.setEnemySpeed(parseFloat(speedSlider.value));
    toastContainer.replaceChildren();
    debugRoutesBtn?.classList.toggle('hud-btn-active', !!game.debugRoutes?.enabled);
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

// --- E.5 : récit, préparation des vagues, victoire ---
function setupLevelFlow() {
  const hudWave      = document.getElementById('hud-wave');
  const prep         = document.getElementById('wave-prep');
  const preview      = document.getElementById('wave-preview');
  const launchBtn    = document.getElementById('wave-launch');
  const storyEl      = document.getElementById('story-screen');
  const storyKicker  = document.getElementById('story-kicker');
  const storyText    = document.getElementById('story-text');
  const storyBtn     = document.getElementById('story-continue');
  const victoryEl    = document.getElementById('victory');
  const victoryLevel = document.getElementById('victory-level');
  const victoryOrgs  = document.getElementById('victory-organs');
  const victoryMsg   = document.getElementById('victory-msg');
  const nextBtn      = document.getElementById('victory-next');
  const replayBtn    = document.getElementById('victory-replay');
  const menuBtn      = document.getElementById('victory-menu');
  const unlockEl     = document.getElementById('victory-unlock');

  // ---- Vague courante dans le HUD : « Vague 2/5 » ----
  const syncWavePill = ({ phase, wave, total }) => {
    hudWave.textContent = `Vague ${wave}/${total}`;
    hudWave.classList.toggle('hud-pill-prep', phase === 'prep');
  };
  syncWavePill({ phase: game.phase, wave: game.waveNumber, total: game.waveCount });

  // ---- E.7 : nouveau niveau → écrans de récit / victoire / préparation fermés ----
  levelResets.push(() => {
    syncWavePill({ phase: game.phase, wave: game.waveNumber, total: game.waveCount });
    storyEl.classList.add('hidden');
    victoryEl.classList.add('hidden');
    prep.classList.add('hidden');
    clearInterval(faceTimer);
    faceTimer = null;
  });

  // ---- Préparation : composition de la prochaine vague + bouton ----
  function renderPreview() {
    preview.replaceChildren();
    const label = document.createElement('span');
    label.className = 'wave-preview-label';
    label.textContent = `Vague ${game.waveNumber}/${game.waveCount}`;
    preview.appendChild(label);
    for (const { maux, count } of waveComposition(game.currentWave)) {
      const mau = resolveMau(maux);
      if (!mau) continue;
      const item = document.createElement('span');
      item.className = 'wave-mau';
      // F.5 : les maux du joueur « en jeu » remplacent le dessin par défaut (jusqu'à 3 montrés)
      const shown = isDefaultMau(mau) && Bestiary.inGame(mau.archetype).length
        ? Bestiary.inGame(mau.archetype).slice(0, 3)
        : [mau];
      for (const m of shown) {
        const img = document.createElement('img');
        img.src = mauDrawing(m);
        img.alt = mauLabel(m);
        img.title = img.alt;
        item.append(img);
      }
      item.append(`×${count}`);
      preview.appendChild(item);
    }
  }

  // Le bouton attend que le visage soit vu (sinon les maux partiraient de nulle part)
  let faceTimer = null;
  const syncLaunch = () => {
    const ready = game.faceTracked;
    launchBtn.disabled = !ready;
    launchBtn.textContent = ready ? `▶ Lancer la vague ${game.waveNumber}` : 'Montre ton visage…';
  };

  launchBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (game.launchWave()) game.audio.playUIClick();
  });

  // ---- Récit ----
  let storyShownAt = 0;
  game.onStory = ({ kind, text, level, wave, total }) => {
    storyKicker.textContent =
      kind === 'intro'   ? level.title :
      kind === 'chapter' ? `Vague ${wave} / ${total}` :
                           'Fin';
    // Texte brut : une ligne vide sépare deux paragraphes (textContent, jamais de HTML)
    storyText.replaceChildren(...text.trim().split(/\n\s*\n/).map(par => {
      const p = document.createElement('p');
      p.textContent = par.trim();
      return p;
    }));
    storyEl.classList.remove('hidden');
    storyShownAt = performance.now();
  };

  storyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    // Petit délai de garde : un tap destiné à autre chose ne fait pas sauter le texte
    if (performance.now() - storyShownAt < 400) return;
    game.audio.playUIClick();
    storyEl.classList.add('hidden');
    game.continueStory();
  });

  // ---- Changements de phase ----
  game.onPhaseChange = (state) => {
    syncWavePill(state);
    const isPrep = state.phase === 'prep';
    prep.classList.toggle('hidden', !isPrep);
    clearInterval(faceTimer);
    faceTimer = null;
    refreshAdvice(); // H.3
    if (isPrep) {
      renderPreview();
      syncLaunch();
      faceTimer = setInterval(syncLaunch, 250);
    }
  };

  // ---- Victoire : organes sauvés ----
  game.onVictory = ({ level, organs }) => {
    victoryLevel.textContent = level.title;
    victoryOrgs.replaceChildren(...organs.map(o => {
      const card = document.createElement('div');
      card.className = 'victory-organ' + (o.alive ? '' : ' victory-organ-dead');
      const icon = document.createElement('span');
      icon.className = 'victory-organ-icon';
      icon.textContent = ORGAN_ICONS[o.id] ?? '•';
      const name = document.createElement('span');
      name.className = 'victory-organ-name';
      name.textContent = o.label;
      const state = document.createElement('span');
      state.className = 'victory-organ-state';
      state.textContent = o.alive ? `${Math.round(100 * o.hp / o.maxHp)} %` : 'détruit';
      card.append(icon, name, state);
      return card;
    }));
    const saved = organs.filter(o => o.alive).length;
    victoryMsg.textContent = saved === organs.length
      ? 'Tous tes organes sont saufs.'
      : `${saved} organe${saved > 1 ? 's' : ''} sur ${organs.length} sauvé${saved > 1 ? 's' : ''}.`;

    // F.5 / G.3 / G.5 : seuls les niveaux du jeu entrent dans la progression et ont une suite
    const kind = levelKind(level);
    const campaign = kind === 'campaign';
    const next = campaign ? nextLevel(level.id) : null;
    nextBtn.classList.toggle('hidden', !next);
    if (next) nextBtn.textContent = `Niveau suivant : ${next.title}`;
    else if (campaign) victoryMsg.textContent += ' Tu as traversé tous les niveaux.';

    // E.7 : progression sauvegardée, et ce que cette victoire débloque
    const { firstWin, create } = campaign ? progress.recordWin(level.id) : { firstWin: false, create: false };
    const unlocks = [];
    if (firstWin && next) unlocks.push(`🔓 Niveau débloqué : ${next.title}`);
    if (create) unlocks.push('🔓 Créer est débloqué dans le menu');
    if (kind === 'mine') {
      // G.3 : gagné par son créateur → traversé (si le niveau n'a pas changé depuis le lancement)
      const rec = MyLevels.get(level.id);
      const fp = levelFingerprint(level);
      if (rec && levelFingerprint(rec.level) === fp) {
        rec.validated = fp;
        MyLevels.put(rec);
        unlocks.push('✓ Niveau traversé : tu peux le partager');
        if (progress.unlockShare()) unlocks.push('🔓 Partager est débloqué dans le menu');
      }
    } else if (kind === 'received') {
      const rec = Received.get(level.id);
      if (rec && !rec.won) { rec.won = true; Received.put(rec); }
    }
    unlockEl.replaceChildren(...unlocks.map(text => {
      const p = document.createElement('p');
      p.textContent = text;
      return p;
    }));
    unlockEl.classList.toggle('hidden', unlocks.length === 0);
    if (campaign) highlightId = (next ?? level).id;

    // E.7 : sans recharger la page (la caméra reste allumée), ou retour au menu
    nextBtn.onclick   = () => { game.audio.playUIClick(); if (next) playLevel(next); };
    replayBtn.onclick = () => { game.audio.playUIClick(); playLevel(level); };
    menuBtn.onclick   = () => backToMenu();

    victoryEl.classList.remove('hidden');
  };
}

// --- E.6 / E.8 : pouvoirs — jauge, bulle bonus, viseur, consignes, effets ---
function setupPowerUI() {
  const reticle   = document.getElementById('breath-reticle');
  const zone      = reticle.querySelector('.breath-zone');
  const open      = reticle.querySelector('.breath-open');
  const hint      = document.getElementById('power-hint');
  const hintText  = hint.querySelector('.power-hint-text');
  const hintLeft  = hint.querySelector('.power-hint-left');
  const hintRight = hint.querySelector('.power-hint-right');
  const hintBar   = hint.querySelector('.power-hint-progress > div');
  const freezeEl  = document.getElementById('freeze-overlay');
  const freezeTxt = freezeEl.querySelector('.freeze-timer span');
  const hudEl     = document.getElementById('hud');
  const orbEl     = document.getElementById('power-orb');
  const orbIcon   = orbEl.querySelector('.power-orb-icon');

  // Lignes des organes du HUD : celles du pouvoir attrapé sont mises en évidence
  const rows = {}, icons = {};
  for (const id of Object.keys(ORGAN_POWER)) {
    const row = document.getElementById('bar-' + id)?.closest('.organ-hp');
    if (!row) continue;
    rows[id] = row;
    icons[id] = document.getElementById('icon-' + id);
  }

  // Jauge commune, sous les organes : ✨ tant qu'aucun pouvoir n'est attrapé, puis l'icône du pouvoir
  const gaugeRow  = document.getElementById('power-row');
  const gaugeIcon = document.getElementById('power-icon');
  const gauge     = document.getElementById('power-bar');
  const gaugeFill = gauge.firstElementChild;

  game.onPowerChange = (st) => {
    const def = st.selected ? POWER_DEFS[st.selected] : null;
    gaugeIcon.textContent = def ? def.icon : '✨';
    gaugeRow.title = def ? `Pouvoir prêt : ${def.name}` : 'Bonus : jauge des pouvoirs';
    gaugeFill.style.width = (100 * st.fill) + '%';
    gauge.classList.toggle('power-bar-ready', st.armed || st.bonus);
    gauge.classList.toggle('power-bar-lost', st.lost);
    gaugeIcon.classList.toggle('organ-icon-ready', st.armed || st.bonus);
    for (const [id, row] of Object.entries(rows)) {
      const mine = !!def && ORGAN_POWER[id] === st.selected;
      row.classList.toggle('power-selected', mine && st.armed);
      icons[id]?.classList.toggle('organ-icon-ready', mine && st.armed);
    }
  };
  game.onPowerChange(game.powerState);

  // Chaque image : bulle bonus, viseur du Souffle, consigne (bulle, yeux, nez), Temps suspendu
  let shown = false, lastZone = -1, hintShown = false, hintPower = null, freezeShown = false;
  let orbShown = false, orbNear = undefined;

  // E.7 : nouveau niveau → jauge vide, pas de pouvoir, plus rien d'affiché
  levelResets.push(() => {
    shown = hintShown = freezeShown = orbShown = false;
    hintPower = null;
    orbNear = undefined;
    lastZone = -1;
    reticle.classList.add('hidden');
    hint.classList.add('hidden');
    freezeEl.classList.add('hidden');
    orbEl.classList.add('hidden');
    hudEl.querySelectorAll('.gust-sweep, .breath-burst, .orb-catch, .orb-fly').forEach(el => el.remove());
    arContainer.classList.remove('shake');
    const st = game.powerState; // null au menu (systèmes du niveau détruits)
    if (st) game.onPowerChange(st);
  });
  game.onPowerFrame = (st) => {
    // E.8 : bulle bonus — suit sa position ; montre le pouvoir de l'organe qui s'en approche
    const o = st.orb;
    if (o.visible !== orbShown) {
      orbShown = o.visible;
      orbEl.classList.toggle('hidden', !orbShown);
      if (orbShown) { // réapparition : petite animation d'entrée
        orbEl.classList.remove('power-orb-in');
        void orbEl.offsetWidth;
        orbEl.classList.add('power-orb-in');
      }
    }
    if (orbShown) {
      orbEl.style.setProperty('--r', o.r + 'px');
      orbEl.style.transform = `translate(${(o.x - o.r).toFixed(1)}px, ${(o.y - o.r).toFixed(1)}px)`;
      if (o.near !== orbNear) {
        orbNear = o.near;
        orbIcon.textContent = orbNear ? POWER_DEFS[orbNear].icon : '✨';
        orbEl.classList.toggle('power-orb-near', !!orbNear);
      }
    }

    // Souffle : la zone a la taille réelle de l'effet à la profondeur du visage ;
    // le disque intérieur grandit avec l'ouverture de la bouche (plein = seuil atteint)
    if (st.aiming !== shown) {
      shown = st.aiming;
      reticle.classList.toggle('hidden', !shown);
    }
    if (shown) {
      const size = Math.round(Math.max(48, Math.min(260, 2 * st.radiusPx)));
      if (size !== lastZone) { lastZone = size; reticle.style.setProperty('--zone', size + 'px'); }
      const k = Math.min(1, st.signal / st.trigger);
      open.style.transform = `translate(-50%, -50%) scale(${(0.15 + 0.85 * k).toFixed(3)})`;
      reticle.classList.toggle('breath-charging', k >= 1);
      zone.classList.toggle('breath-off-face', !st.onFace);
    }

    // Bulle à attraper, yeux, nez : consigne en bas de l'écran
    const want = orbShown ? 'BONUS' : (st.active && st.selected !== 'BREATH' ? st.selected : null);
    if (!!want !== hintShown) {
      hintShown = !!want;
      hint.classList.toggle('hidden', !want);
    }
    if (want) {
      if (hintPower !== want) {
        hintPower = want;
        hint.dataset.power = hintPower;
        hintText.textContent = hintPower === 'BONUS' ? '✨ Touche la bulle : œil, nez ou bouche'
          : hintPower === 'FREEZE' ? '⏳ Ferme les yeux' : `${POWER_DEFS.GUST.icon} Tourne la tête`;
        if (hintPower === 'BONUS') hintBar.style.width = '0%';
      }
    }
    if (want && want !== 'BONUS') {
      const k = Math.min(1, st.signal / st.trigger);
      // Barre : approche du seuil (40 %), puis temps de maintien (60 %)
      hintBar.style.width = (100 * (k < 1 ? 0.4 * k : 0.4 + 0.6 * st.hold)).toFixed(1) + '%';
      if (hintPower === 'GUST') {
        const right = st.gust.yaw >= 0;
        hint.style.setProperty('--k-right', right ? k.toFixed(2) : 0);
        hint.style.setProperty('--k-left', right ? 0 : k.toFixed(2));
        hintLeft.classList.toggle('power-hint-hot', !right && k >= 1);
        hintRight.classList.toggle('power-hint-hot', right && k >= 1);
        hintLeft.lastChild.textContent = st.gust.left;
        hintRight.firstChild.textContent = st.gust.right;
      }
    }

    // Temps suspendu : voile + compte à rebours (s'efface sur la dernière demi-seconde)
    const frozen = st.freezeLeft > 0;
    if (frozen !== freezeShown) {
      freezeShown = frozen;
      freezeEl.classList.toggle('hidden', !frozen);
    }
    if (frozen) {
      freezeTxt.textContent = st.freezeLeft.toFixed(1).replace('.', ',');
      freezeEl.style.opacity = Math.min(1, st.freezeLeft / 0.5).toFixed(2);
    }
  };

  // E.8 : bulle attrapée — éclat sur place, puis l'icône du pouvoir file vers la jauge
  game.onPowerCaught = ({ power, x, y }) => {
    orbShown = false;
    orbEl.classList.add('hidden');
    const pop = document.createElement('div');
    pop.className = 'orb-catch';
    pop.style.left = x + 'px';
    pop.style.top = y + 'px';
    hudEl.appendChild(pop);
    setTimeout(() => pop.remove(), 700);

    const fly = document.createElement('div');
    fly.className = 'orb-fly';
    fly.textContent = POWER_DEFS[power].icon;
    fly.style.left = x + 'px';
    fly.style.top = y + 'px';
    hudEl.appendChild(fly);
    const r = gaugeIcon.getBoundingClientRect();
    const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y;
    const anim = fly.animate?.([
      { transform: 'translate(-50%, -50%) scale(1.8)', opacity: 1 },
      { transform: 'translate(-50%, -50%) scale(2.2)', opacity: 1, offset: 0.25 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.8)`, opacity: 0.9 },
    ], { duration: 750, easing: 'cubic-bezier(.5,0,.3,1)' });
    const done = () => {
      fly.remove();
      gaugeIcon.classList.remove('power-icon-land');
      void gaugeIcon.offsetWidth;
      gaugeIcon.classList.add('power-icon-land');
      setTimeout(() => gaugeIcon.classList.remove('power-icon-land'), 500); // puis la pulsation reprend
    };
    if (anim) anim.onfinish = done; else done();
    setTimeout(() => fly.remove(), 1200);
  };

  game.onPowerFired = (d) => {
    if (d.power === 'BREATH') {
      // Onde qui part du viseur + petite secousse de l'écran
      const burst = document.createElement('div');
      burst.className = 'breath-burst';
      burst.style.setProperty('--zone', (lastZone > 0 ? lastZone : 120) + 'px');
      hudEl.appendChild(burst);
      burst.addEventListener('animationend', () => burst.remove(), { once: true });
      setTimeout(() => burst.remove(), 1000);
      shake();
      game.onToast?.(d.touched > 0
        ? `💨 Souffle ! ${d.touched} mau${d.touched > 1 ? 'x' : ''} touché${d.touched > 1 ? 's' : ''}`
        : '💨 Souffle dans le vide', d.touched > 0 ? 'success' : 'info');
    } else if (d.power === 'FREEZE') {
      freezeEl.classList.remove('freeze-flash');
      void freezeEl.offsetWidth;
      freezeEl.classList.add('freeze-flash'); // le compte à rebours suffit, pas de toast
    } else {
      // Traînées de vent du centre vers le côté regardé
      const sweep = document.createElement('div');
      sweep.className = 'gust-sweep';
      sweep.style.setProperty('--dir', d.side);
      for (let i = 0; i < 10; i++) {
        const streak = document.createElement('i');
        streak.style.top = (22 + Math.random() * 56).toFixed(1) + '%';
        streak.style.animationDelay = (Math.random() * 0.15).toFixed(2) + 's';
        sweep.appendChild(streak);
      }
      hudEl.appendChild(sweep);
      setTimeout(() => sweep.remove(), 1000);
      shake();
      game.onToast?.(d.touched > 0
        ? `${POWER_DEFS.GUST.icon} Bourrasque ! ${d.touched} mau${d.touched > 1 ? 'x' : ''} chassé${d.touched > 1 ? 's' : ''}`
        : `${POWER_DEFS.GUST.icon} Bourrasque dans le vide`, d.touched > 0 ? 'success' : 'info');
    }
  };

  function shake() {
    arContainer.classList.remove('shake');
    void arContainer.offsetWidth;
    arContainer.classList.add('shake');
    arContainer.addEventListener('animationend', () => arContainer.classList.remove('shake'), { once: true });
  }
}

// --- Stop propre quand on quitte la page (libère la caméra) ---
window.addEventListener('beforeunload', () => {
  game.stop().catch(() => {});
});
