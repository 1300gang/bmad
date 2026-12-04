// ============================================================
// ShareUI — Partager (G.4) et niveaux reçus (G.5)
//
//   - Partager : mes niveaux traversés → 📤 Envoyer (un fichier .ftd.json,
//     feuille de partage du téléphone, sinon téléchargement) ;
//     les autres sont grisés, « à traverser d'abord » (règle fondatrice)
//   - Jouer → Niveaux reçus : 📥 Ouvrir un niveau reçu (vérifié avant tout,
//     src/levels/levelPackage.js), liste, jouer, retirer
//
// Les vues sont des <section class="menu-view"> de index.html.
// Tous les textes reçus sont affichés avec textContent (jamais de HTML).
// ============================================================

import { MyLevels, Received } from '../core/LevelStores.js';
import { forgetMauLook } from '../core/MauLook.js';
import { isValidated } from '../levels/fingerprint.js';
import { packageFile, readPackage, PackageError } from '../levels/levelPackage.js';

const $ = (id) => document.getElementById(id);
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

/** « 182 Ko », « 1,4 Mo » */
function formatSize(bytes) {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} Ko`
    : `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} Mo`;
}

function setStatus(node, text, kind = 'info') {
  node.textContent = text;
  node.className = `scan-status scan-status-${kind}`;
  node.classList.toggle('hidden', !text);
}

/**
 * @param {object} opts
 * @param {(name: string) => void} opts.showView
 * @param {() => void} opts.showLevels                 Affiche Jouer (liste des niveaux à jour)
 * @param {(rec: object) => Promise<boolean>} opts.onPlayReceived
 * @param {(id: string) => void} opts.onEdit           Ouvre l'éditeur d'un de mes niveaux
 */
export function setupShareUI({ showView, showLevels, onPlayReceived, onEdit }) {
  // ------------------------------------------------------------
  // Partager (G.4)
  // ------------------------------------------------------------
  const sendList   = $('send-list');
  const sendEmpty  = $('send-empty');
  const sendStatus = $('send-status');

  function renderSend() {
    const list = MyLevels.list();
    sendEmpty.classList.toggle('hidden', list.length > 0);
    sendList.replaceChildren(...list.map((rec) => {
      const ok = isValidated(rec);
      const btn = el('button', 'level-btn' + (ok ? '' : ' level-btn-locked'));
      btn.append(
        el('span', 'level-num', ok ? '📤' : '✏️'),
        el('span', 'level-title', rec.level.title || 'Sans titre'),
        el('span', 'level-meta', ok ? 'Envoyer' : 'À traverser d’abord'),
      );
      // Pas traversé : on ne l'envoie pas (règle fondatrice), on va le jouer dans l'éditeur
      btn.addEventListener('click', () => (ok ? sendLevel(rec.id) : onEdit(rec.id)));
      return btn;
    }));
  }

  function openSend() {
    setStatus(sendStatus, '');
    renderSend();
    showView('send');
  }

  function download(file) {
    const url = URL.createObjectURL(file);
    const a = el('a');
    a.href = url;
    a.download = file.name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  /**
   * Envoie un niveau traversé. Appelé depuis un geste du joueur : le fichier
   * est fabriqué sans attente, puis la feuille de partage s'ouvre (iOS l'exige).
   */
  async function sendLevel(id) {
    const rec = MyLevels.get(id);
    if (!rec || !isValidated(rec)) return;
    let file;
    try {
      file = packageFile(rec.level);
    } catch (err) {
      console.error('[BMAD] Fichier du niveau :', err);
      setStatus(sendStatus, "Le fichier du niveau n'a pas pu être fabriqué.", 'error');
      return;
    }
    const how = `« ${file.name} », ${formatSize(file.size)}. De l'autre côté : Jouer → « Ouvrir un niveau reçu ».`;
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: rec.level.title });
        setStatus(sendStatus, `Niveau envoyé : ${how}`, 'ok');
      } catch (err) {
        if (err?.name === 'AbortError') { setStatus(sendStatus, 'Envoi annulé.'); return; }
        console.warn('[BMAD] Partage impossible, téléchargement :', err);
        download(file);
        setStatus(sendStatus, `Fichier téléchargé : envoie-le par message ou par mail. ${how}`, 'ok');
      }
    } else {
      download(file);
      setStatus(sendStatus, `Fichier téléchargé : envoie-le par message ou par mail. ${how}`, 'ok');
    }
  }

  // ------------------------------------------------------------
  // Niveaux reçus (G.5) — dans Jouer
  // ------------------------------------------------------------
  const recList   = $('received-list');
  const recStatus = $('received-status');
  const recFile   = $('receive-file');
  let highlight = null;

  function renderReceived() {
    const list = Received.list();
    if (!list.length) {
      recList.replaceChildren(el('p', 'received-empty',
        'Quand un proche t’envoie un niveau, ouvre le fichier ici pour le jouer avec ses maux.'));
      return;
    }
    recList.replaceChildren(...list.map((rec) => {
      const lvl = rec.level;
      const row = el('div', 'received-row');
      const btn = el('button', 'level-btn'
        + (rec.won ? ' level-btn-won' : '')
        + (rec.id === highlight ? ' level-btn-selected' : ''));
      const title = el('span', 'level-title', lvl.title);
      if (lvl.author) title.append(el('small', 'level-author', `de ${lvl.author}`));
      btn.append(
        el('span', 'level-num', rec.won ? '✓' : '✉️'),
        title,
        el('span', 'level-meta', plural(lvl.waves.length, 'vague', 'vagues')),
      );
      btn.addEventListener('click', () => onPlayReceived(rec));
      const del = el('button', 'ed-icon received-del', '🗑');
      del.title = 'Retirer ce niveau';
      del.setAttribute('aria-label', del.title);
      del.addEventListener('click', () => {
        if (!confirm(`Retirer « ${lvl.title} » de tes niveaux reçus ?`)) return;
        for (const m of rec.maux ?? []) forgetMauLook(m.id);
        Received.remove(rec.id);
        if (highlight === rec.id) highlight = null;
        setStatus(recStatus, '');
        renderReceived();
      });
      row.append(btn, del);
      return row;
    }));
  }

  function pickFile() {
    recFile.value = '';
    recFile.click();
  }
  $('receive-btn').addEventListener('click', pickFile);
  $('send-receive').addEventListener('click', pickFile);
  recFile.addEventListener('change', () => {
    const file = recFile.files?.[0];
    if (file) importFile(file);
  });

  async function importFile(file) {
    showLevels();
    setStatus(recStatus, 'Je lis le niveau…');
    try {
      const pkg = await readPackage(await file.text());
      const dup = Received.findOrigin(pkg.origin);
      if (dup) {
        highlight = dup.id;
        setStatus(recStatus, `Ce niveau est déjà dans tes niveaux reçus : « ${dup.level.title} ».`);
      } else {
        await Received.put({ id: pkg.id, level: pkg.level, maux: pkg.maux, origin: pkg.origin, won: false });
        highlight = pkg.id;
        const by = pkg.level.author ? `, de ${pkg.level.author}` : '';
        const drawn = pkg.maux.length ? `, avec ${plural(pkg.maux.length, 'mal dessiné', 'maux dessinés')}` : '';
        setStatus(recStatus, `Niveau reçu : « ${pkg.level.title} »${by}${drawn}. Touche-le pour le jouer.`, 'ok');
      }
    } catch (err) {
      if (!(err instanceof PackageError)) console.error('[BMAD] Niveau reçu illisible :', err);
      setStatus(recStatus, err instanceof PackageError ? err.message : "Ce fichier ne s'ouvre pas.", 'error');
    }
    renderReceived();
    recList.querySelector('.level-btn-selected')?.scrollIntoView({ block: 'nearest' });
  }

  return {
    openSend,
    /** Depuis l'éditeur (G.4 AC5) : Partager s'ouvre et le niveau part. */
    sendFromEditor(id) { openSend(); sendLevel(id); },
    renderReceived,
    /** Retour d'une partie : la liste garde le niveau joué en avant. */
    highlight(id) { highlight = id; },
  };
}
