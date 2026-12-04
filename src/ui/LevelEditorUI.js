// ============================================================
// LevelEditorUI — Créer → Mes niveaux (phase 3)
//
//   - liste (G.0)    : mes niveaux, ✓ traversé / à traverser, ＋ Nouveau niveau
//   - éditeur (G.1)  : titre, signature, or de départ, vagues et groupes
//   - récit (G.2)    : ouverture, textes entre les vagues, fin — l'éditeur
//                      se lit comme le niveau se joue
//   - état (G.3)     : traversé ou pas, ▶ Traverser, 📤 Envoyer
//
// Le niveau édité est au format E.5 et enregistré à chaque changement
// (texte : une fraction de seconde après la frappe). Opérations sur les
// vagues : src/levels/editorModel.js. Textes du joueur : textContent.
// ============================================================

import { MyLevels, newLevelId } from '../core/LevelStores.js';
import { Bestiary } from '../core/Bestiary.js';
import { ARCHETYPES } from '../config/archetypes.js';
import { TALISMANS } from '../config/talismans.js';
import { DEFAULT_MAUX, resolveMau, mauDrawing, mauLabel } from '../config/maux.js';
import { validateLevel, waveSize, LEVEL_LIMITS } from '../levels/levelFormat.js';
import { isKnownMau } from '../levels/index.js';
import { isValidated } from '../levels/fingerprint.js';
import * as M from '../levels/editorModel.js';

const $ = (id) => document.getElementById(id);

const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

/** Élément avec classe et texte (textContent : jamais de HTML). */
function el(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}

/**
 * @param {object} opts
 * @param {(name: string) => void} opts.showView
 * @param {(level: object) => Promise<boolean>} opts.onPlay  Lance le niveau sur le visage
 * @param {(id: string) => void} opts.onSend                 Envoie un niveau traversé (G.4)
 */
export function setupLevelEditorUI({ showView, onPlay, onSend }) {
  // ------------------------------------------------------------
  // Liste (G.0)
  // ------------------------------------------------------------
  const listEl    = $('mylevels-list');
  const emptyEl   = $('mylevels-empty');
  const storeNote = $('mylevels-storage');

  function renderList() {
    const list = MyLevels.list();
    emptyEl.classList.toggle('hidden', list.length > 0);
    storeNote.classList.toggle('hidden', MyLevels.persistent);
    listEl.replaceChildren(...list.map((rec) => {
      const ok = isValidated(rec);
      const btn = el('button', 'level-btn' + (ok ? ' level-btn-won' : ''));
      btn.append(
        el('span', 'level-num', ok ? '✓' : '✏️'),
        el('span', 'level-title', rec.level.title || 'Sans titre'),
        el('span', 'level-meta', `${plural(rec.level.waves.length, 'vague', 'vagues')} · ${ok ? 'traversé' : 'à traverser'}`),
      );
      btn.addEventListener('click', () => openEditor(rec.id));
      return btn;
    }));
  }

  function openList() {
    flushSave();
    renderList();
    showView('mylevels');
  }

  /** « Mon niveau », « Mon niveau 2 »… */
  function freshTitle() {
    const titles = new Set(MyLevels.list().map(r => r.level.title));
    if (!titles.has('Mon niveau')) return 'Mon niveau';
    let n = 2;
    while (titles.has(`Mon niveau ${n}`)) n++;
    return `Mon niveau ${n}`;
  }

  $('mylevels-new').addEventListener('click', () => {
    // Premier groupe : le dernier mal dessiné, sinon une fourmi du jeu
    const level = M.newLevel(newLevelId(), Bestiary.list()[0]?.id ?? 'ANT', freshTitle());
    MyLevels.put({ id: level.id, level, validated: null });
    openEditor(level.id);
  });
  $('editor-back').addEventListener('click', openList);

  // ------------------------------------------------------------
  // Éditeur (G.1, G.2)
  // ------------------------------------------------------------
  const f = {
    title: $('ed-title'), author: $('ed-author'),
    gold: $('ed-gold'), goldHint: $('ed-gold-hint'), goldMinus: $('ed-gold-minus'), goldPlus: $('ed-gold-plus'),
    script: $('ed-script'), status: $('ed-status'),
    play: $('ed-play'), send: $('ed-send'), del: $('ed-delete'),
  };
  f.title.maxLength  = LEVEL_LIMITS.titleLength;
  f.author.maxLength = LEVEL_LIMITS.authorLength;

  /** @type {{ id: string, level: object, validated: string|null } | null} */
  let rec = null;
  let saveTimer = null;

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (rec) MyLevels.put(rec);
  }
  function saveSoon() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 400);
  }
  function flushSave() { if (saveTimer) saveNow(); }

  /** Un changement de structure (vague, groupe, menu, or) : enregistré et redessiné tout de suite. */
  function changed() {
    saveNow();
    renderGold();
    renderScript();
    renderStatus();
  }

  function openEditor(id) {
    flushSave();
    rec = MyLevels.get(id);
    if (!rec) { openList(); return; }
    f.title.value  = rec.level.title ?? '';
    f.author.value = rec.level.author ?? '';
    f.play.disabled = false;
    renderGold();
    renderScript();
    renderStatus();
    showView('editor');
  }

  // ---- Titre, signature ----
  f.title.addEventListener('input', () => {
    if (!rec) return;
    rec.level.title = f.title.value;
    saveSoon();
    renderStatus();
  });
  f.author.addEventListener('input', () => {
    if (!rec) return;
    M.setAuthor(rec.level, f.author.value);
    saveSoon();
    renderStatus();
  });
  for (const input of [f.title, f.author]) input.addEventListener('blur', flushSave);

  // ---- Or de départ ----
  const attackCost = TALISMANS.ATTACK.cost;
  function renderGold() {
    if (!rec) return;
    const g = rec.level.startingGold;
    f.gold.textContent = `${g} g`;
    const n = Math.floor(g / attackCost);
    f.goldHint.textContent = n
      ? `De quoi poser ${plural(n, TALISMANS.ATTACK.label, `${TALISMANS.ATTACK.label}s`)} (${attackCost} g)`
      : `Pas de quoi poser une ${TALISMANS.ATTACK.label} (${attackCost} g)`;
    f.goldMinus.disabled = g <= M.EDITOR_LIMITS.goldMin;
    f.goldPlus.disabled  = g >= M.EDITOR_LIMITS.goldMax;
  }
  f.goldMinus.addEventListener('click', () => { if (rec) { M.setGold(rec.level, rec.level.startingGold - M.EDITOR_LIMITS.goldStep); changed(); } });
  f.goldPlus.addEventListener('click',  () => { if (rec) { M.setGold(rec.level, rec.level.startingGold + M.EDITOR_LIMITS.goldStep); changed(); } });

  // ---- Le script : Ouverture → Vague 1 → texte → Vague 2 → … → Fin ----

  /** Zone de texte de récit. slot : 'intro' | 'outro' | n (avant la vague n). */
  function textBlock(slot, label, placeholder) {
    const box = el('label', 'ed-text' + (slot === 'intro' || slot === 'outro' ? ' ed-text-edge' : ''));
    const area = el('textarea');
    area.rows = 2;
    area.maxLength = LEVEL_LIMITS.textLength;
    area.placeholder = placeholder;
    area.value = M.getText(rec.level, slot);
    area.addEventListener('input', () => {
      M.setText(rec.level, slot, area.value);
      saveSoon();
      renderStatus();
    });
    area.addEventListener('blur', flushSave);
    box.append(el('span', null, label), area);
    return box;
  }

  /** Bouton icône. */
  function iconBtn(text, title, onClick, disabled = false) {
    const b = el('button', 'ed-icon', text);
    b.title = title;
    b.setAttribute('aria-label', title);
    b.disabled = disabled;
    b.addEventListener('click', (e) => { e.preventDefault(); onClick(); });
    return b;
  }

  /** Menu du mal : mes maux du bestiaire, puis les maux du jeu. */
  function mauSelect(group) {
    const select = el('select', 'ed-mau');
    const mine = Bestiary.list();
    if (mine.length) {
      const og = document.createElement('optgroup');
      og.label = 'Mes maux';
      og.append(...mine.map(m => {
        // « Bob · fourmi », mais « Fourmi 1 » tout court
        const name = mauLabel(m), kind = ARCHETYPES[m.archetype]?.label ?? '';
        return new Option(name.toLowerCase().includes(kind.toLowerCase()) ? name : `${name} · ${kind.toLowerCase()}`, m.id);
      }));
      select.append(og);
    }
    const game = document.createElement('optgroup');
    game.label = 'Maux du jeu';
    game.append(...Object.keys(DEFAULT_MAUX).map(k => new Option(`${ARCHETYPES[k].label} du jeu`, k)));
    select.append(game);
    if (!resolveMau(group.maux)) {
      const lost = new Option('Mal introuvable : choisis-en un', group.maux);
      lost.disabled = true;
      select.prepend(lost);
    }
    select.value = group.maux;
    select.addEventListener('change', () => { group.maux = select.value; changed(); });
    return select;
  }

  /** Menu à partir d'une liste { valeur, libellé }. */
  function choiceSelect(list, key, current, onChange) {
    const select = el('select');
    select.append(...list.map(it => new Option(it.label, String(it[key]))));
    select.value = String(M.nearest(list, key, current)[key]);
    select.addEventListener('change', () => onChange(Number(select.value)));
    return select;
  }

  function groupRow(wave, group, g) {
    const row = el('div', 'ed-group');
    const mau = resolveMau(group.maux);
    const thumb = el('img', 'ed-thumb');
    thumb.alt = '';
    if (mau) thumb.src = mauDrawing(mau);
    else thumb.classList.add('ed-thumb-lost');

    const head = el('div', 'ed-group-head');
    head.append(thumb, mauSelect(group),
      iconBtn('✕', 'Retirer ces maux', () => { if (M.removeGroup(wave, g)) changed(); }, wave.spawner.length <= 1));

    const count = el('span', 'ed-stepper');
    const minus = el('button', 'ed-step', '−');
    minus.setAttribute('aria-label', 'Un de moins');
    minus.disabled = group.count <= 1;
    minus.addEventListener('click', () => { M.setCount(group, group.count - 1); changed(); });
    const plus = el('button', 'ed-step', '+');
    plus.setAttribute('aria-label', 'Un de plus');
    plus.disabled = group.count >= M.EDITOR_LIMITS.count;
    plus.addEventListener('click', () => { M.setCount(group, group.count + 1); changed(); });
    count.append(minus, el('b', null, `×${group.count}`), plus);

    const rhythm = el('label', 'ed-param');
    rhythm.append(el('span', null, 'Rythme'),
      choiceSelect(M.RHYTHMS, 'delay', group.delay, (v) => { group.delay = v; changed(); }));
    const wait = el('label', 'ed-param');
    wait.append(el('span', null, 'Attente avant'),
      choiceSelect(M.WAITS, 'wait', group.wait ?? 0, (v) => { M.setWait(group, v); changed(); }));

    const params = el('div', 'ed-params');
    params.append(count, rhythm, wait);
    row.append(head, params);
    return row;
  }

  function waveCard(wave, i) {
    const level = rec.level;
    const n = level.waves.length;
    const card = el('div', 'ed-wave');
    const head = el('div', 'ed-wave-head');
    const size = waveSize(wave);
    head.append(
      el('b', 'ed-wave-num', `Vague ${i + 1}`),
      el('span', 'ed-wave-size', plural(size, 'mal', 'maux')),
      iconBtn('↑', 'Monter cette vague', () => { if (M.moveWave(level, i, -1)) changed(); }, i === 0),
      iconBtn('↓', 'Descendre cette vague', () => { if (M.moveWave(level, i, +1)) changed(); }, i === n - 1),
      iconBtn('⧉', 'Dupliquer cette vague', () => { if (M.duplicateWave(level, i)) changed(); }, !M.canAddWave(level)),
      iconBtn('🗑', 'Supprimer cette vague', () => removeWave(i), n <= 1),
    );
    const groups = el('div', 'ed-groups');
    wave.spawner.forEach((group, g) => groups.append(groupRow(wave, group, g)));
    const add = el('button', 'ed-add', '＋ Ajouter des maux à cette vague');
    add.disabled = !M.canAddGroup(wave);
    add.addEventListener('click', () => { if (M.addGroup(wave)) changed(); });
    card.append(head, groups, add);
    return card;
  }

  function removeWave(i) {
    const level = rec.level;
    const text = M.getText(level, M.chapterRemovedWith(i)).trim();
    const msg = `Supprimer la vague ${i + 1} ?` + (text ? `\nLe texte « ${text.slice(0, 60)}${text.length > 60 ? '…' : ''} » partira avec elle.` : '');
    if (!confirm(msg)) return;
    if (M.removeWave(level, i)) changed();
  }

  function renderScript() {
    if (!rec) return;
    const level = rec.level;
    const parts = [textBlock('intro', '📖 Ouverture', "Ce qu'on lit avant la première vague (facultatif)")];
    level.waves.forEach((wave, i) => {
      if (i > 0) parts.push(textBlock(i + 1, `📖 Entre la vague ${i} et la vague ${i + 1}`, 'Un chapitre (facultatif)'));
      parts.push(waveCard(wave, i));
    });
    const addWave = el('button', 'ed-add ed-add-wave', '＋ Ajouter une vague');
    addWave.disabled = !M.canAddWave(level);
    addWave.addEventListener('click', () => { if (M.addWave(level)) changed(); });
    parts.push(addWave, textBlock('outro', '🏁 Fin · révélée à la victoire', 'Le dernier mot (facultatif)'));
    f.script.replaceChildren(...parts);
  }

  // ---- État (G.3) : traversé, pas encore, ou ce qui manque ----
  function renderStatus() {
    if (!rec) return;
    const errors = validateLevel(rec.level, { isKnownMau });
    let text, kind;
    if (!rec.level.title.trim()) {
      text = 'Donne un titre à ton niveau.'; kind = 'error';
    } else if (errors.length) {
      const lost = rec.level.waves.some(w => w.spawner.some(g => !resolveMau(g.maux)));
      text = lost ? "Un mal de ce niveau n'existe plus : choisis-en un autre." : errors[0];
      kind = 'error';
    } else if (isValidated(rec)) {
      text = '✓ Traversé : tu peux le partager. Toute modification retire la validation.'; kind = 'ok';
    } else if (rec.validated) {
      text = 'Modifié depuis ta victoire : traverse-le de nouveau pour pouvoir le partager.'; kind = 'todo';
    } else {
      text = 'Pas encore traversé : gagne-le sur ton visage pour pouvoir le partager.'; kind = 'todo';
    }
    f.status.textContent = text;
    f.status.className = `ed-status ed-status-${kind}`;
    const ok = kind !== 'error';
    if (f.play.textContent !== 'Lancement…') {
      f.play.disabled = !ok;
      f.play.textContent = kind === 'ok' ? '▶ Rejouer mon niveau' : '▶ Traverser mon niveau';
    }
    f.send.classList.toggle('hidden', kind !== 'ok');
  }

  f.play.addEventListener('click', async () => {
    if (!rec) return;
    saveNow();
    f.play.disabled = true;
    f.play.textContent = 'Lancement…';
    // Une copie : le niveau joué ne bouge plus, même si l'éditeur change ensuite
    await onPlay(structuredClone(rec.level));
    f.play.textContent = '';
    renderStatus();     // lancement raté (caméra refusée…) : le bouton revient
  });

  f.send.addEventListener('click', () => { if (rec && isValidated(rec)) { saveNow(); onSend(rec.id); } });

  f.del.addEventListener('click', () => {
    if (!rec) return;
    if (!confirm(`Supprimer le niveau « ${rec.level.title || 'Sans titre'} » ?`)) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    MyLevels.remove(rec.id);
    rec = null;
    openList();
  });

  return {
    open: openList,
    /** Après une partie : retour sur l'éditeur de ce niveau. */
    reopen(id) { if (MyLevels.has(id)) openEditor(id); else openList(); },
    openEditor,
  };
}
