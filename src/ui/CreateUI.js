// ============================================================
// CreateUI — écrans de Créer (phase 2)
//
//   - bestiaire (F.0) : grille des maux, imprimer la feuille, scanner
//   - scan (F.2)      : lecture de la photo, revue, retouche, ajout
//   - fiche (F.3)     : menus, nom, récit, aperçu animé (F.4), essai (F.5)
//                       pattes et roues : le même rig qu'en jeu, sur un sol plat
//
// Les vues sont des <section class="menu-view"> de index.html ; main.js
// fournit showView() et le lancement d'un niveau d'essai.
// Tous les textes du joueur sont affichés avec textContent (jamais de HTML).
// ============================================================

import * as THREE from 'three';
import { Bestiary, newMauId } from '../core/Bestiary.js';
import { prepareMauLook, forgetMauLook } from '../core/MauLook.js';
import { ARCHETYPES, ARCHETYPE_TRAITS } from '../config/archetypes.js';
import {
  MOVE_OPTIONS, BODY_OPTIONS, SIZE_OPTIONS, LEG_LENGTHS, SIZE_SCALE,
  defaultOptions, normalizeOptions, deriveArchetype, MAU_NAME_MAX, MAU_STORY_MAX,
} from '../config/maux.js';
import { fileToCanvas, readSheet, ScanError } from '../sheet/scan.js';
import { cutout, renderCutout, cutoutPng, removeEnclosedWhite, undoCutout } from '../sheet/cutout.js';
import { makeRig } from '../entities/Rigs.js';
import { MyLevels } from '../core/LevelStores.js';
import { usesMau, replaceMauRef } from '../levels/editorModel.js';
import { isValidated } from '../levels/fingerprint.js';

const $ = (id) => document.getElementById(id);

/** Le nom des maux d'un archétype, au pluriel, pour la case « en jeu ». */
const PLURAL = { ANT: 'des fourmis', BEETLE: 'des scarabées', FLY: 'des mouches', HORNET: null };
/** « une fourmi », « un scarabée »… */
const ONE = { ANT: 'une fourmi', BEETLE: 'un scarabée', FLY: 'une mouche', HORNET: 'un frelon' };


/**
 * @param {object} opts
 * @param {(name: string) => void} opts.showView
 * @param {(mau: object) => Promise<boolean>} opts.onTry  Lance le niveau d'essai d'un mal
 */
export function setupCreateUI({ showView, onTry }) {
  // ------------------------------------------------------------
  // Bestiaire (F.0)
  // ------------------------------------------------------------
  const grid      = $('bestiary-grid');
  const empty     = $('bestiary-empty');
  const countEl   = $('bestiary-count');
  const fileInput = $('scan-file');
  const storeNote = $('bestiary-storage');

  function renderBestiary() {
    const list = Bestiary.list();
    countEl.textContent = list.length
      ? `${list.length} ${list.length > 1 ? 'maux' : 'mal'} dans ton bestiaire`
      : '';
    empty.classList.toggle('hidden', list.length > 0);
    storeNote.classList.toggle('hidden', Bestiary.persistent);
    grid.replaceChildren(...list.map((mau) => {
      const btn = document.createElement('button');
      btn.className = 'mau-card' + (mau.inGame ? ' mau-card-ingame' : '');
      const thumb = document.createElement('span');
      thumb.className = 'mau-thumb';
      const img = document.createElement('img');
      img.src = mau.drawing;
      img.alt = '';
      thumb.appendChild(img);
      const name = document.createElement('span');
      name.className = 'mau-name';
      name.textContent = mau.name || ARCHETYPES[mau.archetype]?.label || '?';
      const kind = document.createElement('span');
      kind.className = 'mau-kind';
      kind.textContent = (ARCHETYPES[mau.archetype]?.label ?? '') + (mau.inGame ? ' · en jeu' : '');
      btn.append(thumb, name, kind);
      btn.addEventListener('click', () => openSheet(mau.id));
      return btn;
    }));
  }

  function openBestiary() {
    stopPreview();
    renderBestiary();
    showView('create');
  }

  $('scan-btn').addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
  $('scan-retry').addEventListener('click', () => { fileInput.value = ''; fileInput.click(); });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (file) runScan(file);
  });
  for (const id of ['scan-back', 'mau-back']) $(id).addEventListener('click', openBestiary);

  // ------------------------------------------------------------
  // Scan (F.2)
  // ------------------------------------------------------------
  const scanStatus = $('scan-status');
  const scanGrid   = $('scan-grid');
  const scanAdd    = $('scan-add');
  const retouch    = $('scan-retouch');
  const retouchCv  = $('retouch-canvas');
  /** @type {{ card: object, cut: object, keep: boolean }[]} */
  let found = [];
  let layoutId = null;
  let retouchItem = null;

  const nextFrame = () => new Promise(r => setTimeout(r, 30));

  function setScanStatus(text, kind = 'info') {
    scanStatus.textContent = text;
    scanStatus.className = 'scan-status scan-status-' + kind;
    scanStatus.classList.toggle('hidden', !text);
  }

  async function runScan(file) {
    found = [];
    scanGrid.replaceChildren();
    scanAdd.classList.add('hidden');
    retouch.classList.add('hidden');
    $('scan-retry').classList.add('hidden');
    showView('scan');
    try {
      setScanStatus('Je lis la photo…');
      await nextFrame();
      const canvas = await fileToCanvas(file);
      setScanStatus('Je cherche les 4 carrés des coins…');
      await nextFrame();
      const sheet = await readSheet(canvas);
      layoutId = sheet.layout.id;
      setScanStatus(`Feuille trouvée (${sheet.codes.length} coins sur 4). Je détoure les dessins…`);
      await nextFrame();
      for (const { card, image, ppm } of sheet.cards) {
        const cut = cutout(image, ppm);
        if (!cut.empty) found.push({ card, cut, keep: true });
        await nextFrame(); // l'écran reste vivant pendant le calcul
      }
      if (!found.length) {
        setScanStatus('Toutes les cartes sont vides. Dessine tes maux sur la feuille, puis reprends une photo.', 'error');
        $('scan-retry').classList.remove('hidden');
        return;
      }
      setScanStatus(`${found.length} dessin${found.length > 1 ? 's' : ''} trouvé${found.length > 1 ? 's' : ''}. ` +
        'Touche un dessin pour enlever un blanc entre deux traits.', 'ok');
      renderScanGrid();
    } catch (err) {
      console.error('[BMAD] Scan :', err);
      const msg = err instanceof ScanError ? err.message
        : /Téléchargement/.test(err?.message ?? '') ? 'Connexion internet nécessaire pour lire les QR codes la première fois.'
        : `Lecture impossible : ${err?.message ?? err}`;
      setScanStatus(msg, 'error');
      $('scan-retry').classList.remove('hidden');
    }
  }

  function renderScanGrid() {
    scanGrid.replaceChildren(...found.map((item) => {
      const el = document.createElement('div');
      el.className = 'scan-item' + (item.keep ? '' : ' scan-item-off');
      const pic = document.createElement('button');
      pic.className = 'scan-pic';
      const r = renderCutout(item.cut);
      if (r) pic.appendChild(r.canvas);
      pic.addEventListener('click', () => openRetouch(item));
      const label = document.createElement('span');
      label.className = 'scan-label';
      label.textContent = ARCHETYPES[item.card.archetype]?.label ?? item.card.id;
      const toggle = document.createElement('button');
      toggle.className = 'scan-toggle';
      toggle.textContent = item.keep ? '✓ Gardé' : 'Écarté';
      toggle.addEventListener('click', () => { item.keep = !item.keep; renderScanGrid(); });
      el.append(pic, label, toggle);
      return el;
    }));
    const n = found.filter(f => f.keep).length;
    scanAdd.textContent = n ? `Ajouter ${n} ${n > 1 ? 'maux' : 'mal'} au bestiaire` : 'Aucun dessin gardé';
    scanAdd.disabled = n === 0;
    scanAdd.classList.remove('hidden');
    $('scan-retry').classList.remove('hidden');
  }

  // Retouche : toucher un blanc fermé l'enlève
  function openRetouch(item) {
    retouchItem = item;
    retouch.classList.remove('hidden'); // visible d'abord : la taille de la zone est connue
    drawRetouch();
  }
  function drawRetouch() {
    const r = renderCutout(retouchItem.cut);
    if (!r) return;
    retouchCv.width = r.canvas.width;
    retouchCv.height = r.canvas.height;
    retouchCv.getContext('2d').drawImage(r.canvas, 0, 0);
    // Le plus grand possible dans la zone (le doigt vise mieux)
    const stage = retouchCv.parentElement;
    const k = Math.min((stage.clientWidth - 24) / r.canvas.width, (stage.clientHeight - 24) / r.canvas.height);
    if (k > 0) {
      retouchCv.style.width  = `${Math.floor(r.canvas.width * k)}px`;
      retouchCv.style.height = `${Math.floor(r.canvas.height * k)}px`;
    }
    retouchCv.dataset.x0 = r.box.x0;
    retouchCv.dataset.y0 = r.box.y0;
    $('retouch-undo').disabled = retouchItem.cut.history.length === 0;
  }
  retouchCv.addEventListener('click', (e) => {
    if (!retouchItem) return;
    const rect = retouchCv.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width * retouchCv.width + Number(retouchCv.dataset.x0);
    const y = (e.clientY - rect.top) / rect.height * retouchCv.height + Number(retouchCv.dataset.y0);
    if (removeEnclosedWhite(retouchItem.cut, x, y)) drawRetouch();
  });
  $('retouch-undo').addEventListener('click', () => { if (retouchItem && undoCutout(retouchItem.cut)) drawRetouch(); });
  $('retouch-done').addEventListener('click', () => {
    retouch.classList.add('hidden');
    retouchItem = null;
    renderScanGrid();
  });

  scanAdd.addEventListener('click', () => {
    const now = Date.now();
    const counts = {};
    for (const m of Bestiary.list()) counts[m.archetype] = (counts[m.archetype] ?? 0) + 1;
    const created = [];
    found.filter(f => f.keep).forEach((item, i) => {
      const png = cutoutPng(item.cut);
      if (!png) return;
      const arch = item.card.archetype;
      counts[arch] = (counts[arch] ?? 0) + 1;
      created.push({
        id: newMauId(),
        archetype: arch,
        options: defaultOptions(arch),
        drawing: png.dataUrl,
        name: `${ARCHETYPES[arch]?.label ?? 'Mal'} ${counts[arch]}`,
        story: '',
        inGame: true,
        source: { sheet: layoutId, card: item.card.id, mm: png.mm },
        created: now + (found.length - i), // ordre de la feuille en tête du bestiaire
      });
    });
    Bestiary.putMany(created);
    found = [];
    openBestiary();
  });

  // ------------------------------------------------------------
  // Fiche du mal (F.3)
  // ------------------------------------------------------------
  const f = {
    name: $('mau-name'), story: $('mau-story'), move: $('mau-move'), body: $('mau-body'), size: $('mau-size'),
    legsBox: $('mau-legs'), length: $('mau-length'),
    behaviour: $('mau-behaviour'), inGame: $('mau-ingame'), inGameLabel: $('mau-ingame-label'),
    tryBtn: $('mau-try'), del: $('mau-delete'), preview: $('mau-preview'),
  };
  f.name.maxLength = MAU_NAME_MAX;
  f.story.maxLength = MAU_STORY_MAX;

  // Menus remplis une fois depuis maux.js
  const fill = (select, entries) => select.replaceChildren(...entries.map(([v, label]) => new Option(label, v)));
  f.move.replaceChildren(...[['ground', 'Au sol'], ['air', "En l'air"]].map(([g, label]) => {
    const og = document.createElement('optgroup');
    og.label = label;
    og.append(...Object.entries(MOVE_OPTIONS[g]).map(([v, l]) => new Option(l, v)));
    return og;
  }));
  fill(f.body, Object.entries(BODY_OPTIONS));
  fill(f.size, Object.entries(SIZE_OPTIONS));
  fill(f.length, Object.entries(LEG_LENGTHS));

  let current = null;
  let saveTimer = null;

  function openSheet(id) {
    const mau = Bestiary.get(id);
    if (!mau) { openBestiary(); return; }
    current = mau;
    mau.options = normalizeOptions(mau.options);
    f.name.value  = mau.name ?? '';
    f.story.value = mau.story ?? '';
    f.move.value  = mau.options.move;
    f.body.value  = mau.options.body;
    f.size.value  = mau.options.size;
    f.length.value = mau.options.legs.length;
    f.inGame.checked = !!mau.inGame;
    f.tryBtn.disabled = false;
    f.tryBtn.textContent = '▶ Essayer sur mon visage';
    syncSheet();
    showView('mau');
    startPreview();
  }

  /** Ce qui dépend des menus : réglages des pattes, comportement, case « en jeu ». */
  function syncSheet() {
    const mau = current;
    f.legsBox.classList.toggle('hidden', mau.options.move !== 'legs');
    const arch = mau.archetype;
    f.behaviour.textContent = `Se comporte comme : ${ARCHETYPES[arch].label} (${ARCHETYPE_TRAITS[arch]})`;
    // G.3 : changer son corps ou son déplacement change le jeu des niveaux traversés où il joue
    const crossed = levelsUsing(mau.id).filter(isValidated).length;
    if (crossed) {
      f.behaviour.textContent += `. Il joue dans ${crossed > 1 ? `${crossed} de tes niveaux traversés` : 'un de tes niveaux traversés'} :`
        + ' changer son corps ou son déplacement retire la validation.';
    }
    const plural = PLURAL[arch];
    f.inGame.disabled = !plural;
    f.inGameLabel.textContent = plural
      ? `En jeu : remplace le dessin ${plural} dans les niveaux du jeu`
      : 'Pas de frelon dans les niveaux du jeu : essaie-le sur ton visage, ou mets-le dans un de tes niveaux';
  }

  function readOptions() {
    return normalizeOptions({
      move: f.move.value, body: f.body.value, size: f.size.value,
      legs: { length: f.length.value },
    });
  }

  function saveNow() {
    clearTimeout(saveTimer);
    if (current) Bestiary.put(current);
  }

  for (const el of [f.move, f.body, f.size, f.length]) {
    el.addEventListener('change', () => {
      if (!current) return;
      current.options = readOptions();
      current.archetype = deriveArchetype(current.options);
      syncSheet();
      saveNow();           // nouvelle version du mal → nouvelle composition
      startPreview();
    });
  }
  f.inGame.addEventListener('change', () => {
    if (!current) return;
    current.inGame = f.inGame.checked;
    saveNow();
  });
  for (const [el, key] of [[f.name, 'name'], [f.story, 'story']]) {
    el.addEventListener('input', () => {
      if (!current) return;
      current[key] = el.value;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(saveNow, 400);
    });
    el.addEventListener('blur', saveNow);
  }

  /** G.1 : mes niveaux qui citent ce mal. */
  const levelsUsing = (id) => MyLevels.list().filter(rec => usesMau(rec.level, id));

  f.del.addEventListener('click', () => {
    if (!current) return;
    const label = current.name || ARCHETYPES[current.archetype]?.label;
    const using = levelsUsing(current.id);
    const where = using.length
      ? `\nIl joue dans ${using.length > 1 ? `${using.length} de tes niveaux` : 'un de tes niveaux'} : ` +
        `${ONE[current.archetype] ?? 'un mal'} du jeu y prendra sa place.`
      : '';
    if (!confirm(`Supprimer « ${label} » ? Il disparaîtra de ton bestiaire.${where}`)) return;
    clearTimeout(saveTimer);
    // G.1 : le niveau reste jouable, avec le mal du jeu du même archétype
    for (const rec of using) replaceMauRef(rec.level, current.id, current.archetype);
    if (using.length) MyLevels.putMany(using);
    forgetMauLook(current.id);
    Bestiary.remove(current.id);
    current = null;
    openBestiary();
  });

  f.tryBtn.addEventListener('click', async () => {
    if (!current) return;
    saveNow();
    stopPreview();
    f.tryBtn.disabled = true;
    f.tryBtn.textContent = 'Lancement…';
    const ok = await onTry(current);
    if (!ok) {
      f.tryBtn.disabled = false;
      f.tryBtn.textContent = '▶ Essayer sur mon visage';
      startPreview();
    }
  });

  // ---- Aperçu animé (F.4) : planche de l'appendice + animation de l'archétype ----
  let raf = 0;
  let look = null;

  async function startPreview() {
    stopPreview();
    const mau = current;
    if (!mau) return;
    look = await prepareMauLook(mau);
    if (current !== mau || !look) return;
    walker = look.rig ? makeWalker(look.rig) : null;
    const t0 = performance.now();
    const loop = (now) => {
      drawPreview((now - t0) / 1000, mau);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  function stopPreview() {
    cancelAnimationFrame(raf);
    raf = 0;
  }

  // ---- Pattes et roues de l'aperçu : le rig du jeu sur un sol plat, vu de dessus un peu incliné ----
  // Unités : taille du corps = 1. Le corps se promène (virages, arrêts où il piétine
  // ou patine), la vue le suit ; les taches de la peau défilent dessous.
  let walker = null;
  const TILT = 0.5;                       // inclinaison de la vue (rad)
  const LIFT = 0.42;                      // corps au-dessus du sol (comme en jeu)
  const _v3 = new THREE.Vector3();
  const _flat = (p, n, out) => { out.point.set(p.x, 0, p.z); out.normal.set(0, 1, 0); return out; };
  const FRECKLES = Array.from({ length: 16 }, (_, i) => {
    const r = (k) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    return [r(1) * 3, r(2) * 3, 0.03 + r(3) * 0.05];
  });

  function makeWalker(spec) {
    return {
      rig: makeRig(spec, 1),
      color: spec.color,
      pos: new THREE.Vector3(), root: new THREE.Vector3(), quat: new THREE.Quaternion(),
      n: new THREE.Vector3(0, 1, 0), eye: new THREE.Vector3(), heading: 0, last: null,
    };
  }

  /** Avance le promeneur ; renvoie true s'il avance (false = arrêt, il piétine ou patine). */
  function stepWalker(w, t, speed) {
    const dt = w.last == null ? 0 : Math.min(0.05, t - w.last);
    w.last = t;
    const walking = (t % 7) < 5.2;
    w.heading = 0.7 * Math.sin(t * 0.45) + 0.25 * Math.sin(t * 1.3);
    if (walking) w.pos.add(new THREE.Vector3(Math.sin(w.heading), 0, Math.cos(w.heading)).multiplyScalar(speed * dt));
    w.quat.setFromAxisAngle(w.n, w.heading);
    w.root.copy(w.pos).setY(LIFT);
    // Œil de la vue (au-dessus, incliné de TILT vers le bas de l'aperçu) : les roues se tournent vers lui
    w.eye.copy(w.pos).add(_v3.set(0, Math.cos(TILT), -Math.sin(TILT)).multiplyScalar(100));
    w.rig.update(dt, { root: w.root, quat: w.quat, ground: w.pos, n: w.n, arrived: !walking, eye: w.eye }, _flat);
    return walking;
  }

  function drawRigPreview(ctx, P, t, mau) {
    const w = walker;
    const arch = ARCHETYPES[mau.archetype];
    stepWalker(w, t, mau.options.body === 'heavy' ? 0.5 : 0.8);
    const unit = P * 0.3 * (SIZE_SCALE[mau.options.size] ?? 1);
    const cT = Math.cos(TILT), sT = Math.sin(TILT);
    // Monde → écran : la droite du dessin (x négatif) à droite, l'avant (z) vers le haut, la hauteur (y) aussi
    const sx = (p) => P / 2 - (p.x - w.pos.x) * unit;
    const sy = (p) => P * 0.55 - ((p.z - w.pos.z) * cT + p.y * sT) * unit;

    // Taches de la peau qui défilent
    ctx.fillStyle = 'rgba(150, 85, 60, 0.28)';
    const T = 3, ox = Math.floor(w.pos.x / T) * T, oz = Math.floor(w.pos.z / T) * T;
    for (const [fx, fz, fr] of FRECKLES) {
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const p = { x: ox + fx + i * T, y: 0, z: oz + fz + j * T };
        const x = sx(p), y = sy(p);
        if (x < -10 || y < -10 || x > P + 10 || y > P + 10) continue;
        ctx.beginPath(); ctx.ellipse(x, y, fr * unit, fr * unit * cT, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Ombre du corps
    ctx.save();
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#5a3020';
    ctx.beginPath();
    ctx.ellipse(sx(w.pos), sy(w.pos), unit * 0.42, unit * 0.42 * cT, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Pattes ou roues : le même rig qu'en jeu, dessiné à plat
    w.rig.draw2d(ctx, (p) => [sx(p), sy(p)], unit, w.color);

    // Corps : face caméra, tête dans le sens de marche, rebond des pas
    const frame = look.canvases[0];
    const max = Math.max(frame.width, frame.height);
    const k = unit * look.bodyScale / max;
    const fw = frame.width * k, fh = frame.height * k;
    const calm = w.rig.calm;
    let sxk = 1, syk = 1, rot = 0;
    if (arch.anim === 'trot') { sxk = 1 + 0.06 * calm * Math.sin(t * 18 + 1.5); syk = 1 + 0.09 * calm * Math.sin(t * 18); rot = 0.16 * calm * Math.sin(t * 9); }
    else if (arch.anim === 'sway') { rot = 0.12 * calm * Math.sin(t * 4) + 0.05 * Math.sin(t * 2); }
    const c = { x: w.root.x, y: w.root.y + w.rig.bob, z: w.root.z };
    ctx.translate(sx(c), sy(c));
    ctx.rotate(-w.heading + rot);
    ctx.scale(sxk, syk);
    ctx.drawImage(frame, -look.center.x * fw, -(1 - look.center.y) * fh, fw, fh);
  }

  function drawPreview(t, mau) {
    const cv = f.preview;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const S = cv.clientWidth || 200;
    if (cv.width !== Math.round(S * dpr)) { cv.width = Math.round(S * dpr); cv.height = Math.round(S * dpr); }
    const ctx = cv.getContext('2d');
    const P = cv.width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, P, P);
    // Fond couleur peau
    const g = ctx.createRadialGradient(P * 0.45, P * 0.4, P * 0.05, P / 2, P / 2, P * 0.72);
    g.addColorStop(0, '#f6d2b8');
    g.addColorStop(1, '#d9a585');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, P, P);

    if (walker) { drawRigPreview(ctx, P, t, mau); return; }

    const arch = ARCHETYPES[mau.archetype];
    const frame = look.canvases[look.fps ? Math.floor(t * look.fps) % look.canvases.length : 0];
    // Taille : le corps occupe ~50 % de l'aperçu (× Taille), l'image entière tient dedans
    const body = P * 0.5 * (SIZE_SCALE[mau.options.size] ?? 1);
    const max = Math.max(frame.width, frame.height);
    const k0 = body * look.bodyScale / max;
    const k = Math.min(k0, P * 0.94 / max);
    const fw = frame.width * k, fh = frame.height * k;

    // Animation procédurale de l'archétype (comme Enemy._animate)
    let sx = 1, sy = 1, rot = 0, jx = 0, jy = 0;
    if (arch.anim === 'trot') { sx = 1 + 0.06 * Math.sin(t * 18 + 1.5); sy = 1 + 0.09 * Math.sin(t * 18); rot = 0.16 * Math.sin(t * 9); }
    else if (arch.anim === 'sway') { rot = 0.12 * Math.sin(t * 4) + 0.05 * Math.sin(t * 2); sx = 1 + 0.05 * Math.sin(t * 8); }
    else if (arch.anim === 'buzz') { rot = 0.18 * Math.sin(t * 3); jx = 2 * Math.sin(t * 23); jy = 2 * Math.sin(t * 31 + 1); }

    ctx.translate(P / 2 + jx * dpr, P / 2 + jy * dpr);
    ctx.rotate(rot);
    ctx.scale(sx, sy);
    // Ombre douce sous les maux au sol
    if (arch.locomotion !== 'air') {
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#5a3020';
      ctx.beginPath();
      ctx.ellipse(0, fh * 0.06, fw * 0.36, fh * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.drawImage(frame, -look.center.x * fw, -(1 - look.center.y) * fh, fw, fh);
  }

  return {
    open: openBestiary,
    /** Après un essai : retour sur la fiche du mal essayé, sinon le bestiaire. */
    reopen(mauId) { if (mauId && Bestiary.has(mauId)) openSheet(mauId); else openBestiary(); },
    stopPreview,
  };
}
