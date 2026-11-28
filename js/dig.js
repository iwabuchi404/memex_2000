/* 分割投影 digui（語句の行末に関連資料を差し込む）・前利用者のメモ・階層パンくず */
import { $, esc, metaOf, reduce, shortDate, renderParagraphs, noteChip, CORE_IDS, getDoc } from './util.js';
import { stage, strip } from './dom.js';
import { splitSound, focusLockSound } from './audio.js';
import { activeReel, frames, curIdx, goToFrame, pulseReticle, updateScrollFade, refreshTrailMarks } from './reel.js';
import { markDug, markMemo } from './trail.js';
import { NOTE_MAX, getNote, addNote, updateNote, getAppend, setAppend } from './notes.js';
/* ---------- Range計測による分割投影 digui ---------- */
function insertAtVisualLineEnd(para, anchorEl, blockEl){
  const rects = anchorEl.getClientRects();
  if (!rects.length){ para.appendChild(blockEl); return; }
  const lastRect = rects[rects.length - 1];
  const lineBottom = lastRect.bottom;
  const pRect = para.getBoundingClientRect();
  const stemX = Math.max(14, Math.min(pRect.width - 14, (lastRect.left + lastRect.width / 2) - pRect.left));
  blockEl.style.setProperty('--stem-x', stemX + 'px');

  const range = document.createRange();
  let node = anchorEl.nextSibling;
  while (node){
    if (node.nodeType === Node.ELEMENT_NODE){
      if (node.tagName === 'BR'){ para.insertBefore(blockEl, node.nextSibling); return; }
      if (node.classList.contains('dig')){ node = node.nextSibling; continue; }
      const nr = node.getClientRects();
      if (nr.length && nr[0].top >= lineBottom - 3){ para.insertBefore(blockEl, node); return; }
      if (nr.length > 1 && nr[nr.length - 1].top >= lineBottom - 3){ para.insertBefore(blockEl, node.nextSibling); return; }
    } else if (node.nodeType === Node.TEXT_NODE && node.data.length > 0){
      range.selectNodeContents(node);
      const tr = range.getClientRects();
      let wraps = false;
      for (let i = 0; i < tr.length; i++){ if (tr[i].top >= lineBottom - 3){ wraps = true; break; } }
      if (wraps){
        let lo = 0, hi = node.data.length;
        while (lo < hi){
          const mid = (lo + hi) >> 1;
          range.setStart(node, mid); range.setEnd(node, Math.min(mid + 1, node.data.length));
          const cr = range.getClientRects();
          if (cr.length && cr[0].top >= lineBottom - 3) hi = mid; else lo = mid + 1;
        }
        if (lo === 0) para.insertBefore(blockEl, node);
        else if (lo < node.data.length) para.insertBefore(blockEl, node.splitText(lo));
        else para.insertBefore(blockEl, node.nextSibling);
        return;
      }
    }
    node = node.nextSibling;
  }
  para.appendChild(blockEl);
}

function syncParentHighlight(parentDig){
  if (!parentDig) return;
  const activeChild = parentDig.querySelector(':scope > .dig-body > .para > .dig:not(.closing)');
  parentDig.classList.toggle('has-child', !!activeChild);
  parentDig.querySelectorAll(':scope > .dig-body > .para').forEach(pb => {
    pb.classList.toggle('active-branch', !!(activeChild && pb.contains(activeChild)));
  });
}

function closeDig(digEl, instant){
  if (!digEl || !digEl.isConnected) return;
  const para = digEl.parentElement, anchor = digEl._anchor;
  const parentDig = para ? para.closest('.dig') : null;
  if (anchor){ anchor.classList.remove('open'); anchor.setAttribute('aria-expanded','false'); }

  const finish = () => {
    digEl.remove();
    if (para) para.normalize();
    syncParentHighlight(parentDig);
    updateChrome();
    updateScrollFade(frames[curIdx]);
  };
  if (instant || reduce){ finish(); return; }
  digEl.classList.add('closing');
  syncParentHighlight(parentDig);
  setTimeout(finish, 175);
}

function closeDirectDigsIn(para){
  [...para.querySelectorAll(':scope > .dig')].forEach(el => closeDig(el, true));
}

function digFromLink(lk){
  stage.classList.remove('virgin');
  const toId = lk.dataset.to, word = lk.dataset.word || lk.textContent, d = getDoc(toId);
  if (!d) return;
  const pi = activeReel.indexOf(toId);
  if (pi >= 0){ goToFrame(pi); return; }

  const para = lk.closest('.para');
  const parentDig = para.closest('.dig');
  const depth = parentDig ? Number(parentDig.dataset.depth) + 1 : 1;

  if (lk.classList.contains('open')){
    const ex = [...para.querySelectorAll(':scope > .dig')].find(x => x._anchor === lk);
    if (ex) closeDig(ex, false);
    splitSound(depth, false, true);
    return;
  }
  closeDirectDigsIn(para);

  const isCore = CORE_IDS.has(toId);
  const el = document.createElement('div');
  el.className = `dig ${d.kind}${isCore ? ' core' : ''}`;
  el.dataset.to = toId; el.dataset.word = word; el.dataset.depth = String(depth);
  el._anchor = lk;
  el.innerHTML = `
    <div class="dig-head">
      <span class="dig-ch mono">CH-${depth + 1}</span>
      <span class="dig-yr mono">${esc(d.year || '----')}</span>
      <span class="dig-title">${esc(d.src || d.title)}</span>
      <button type="button" class="dig-close" aria-label="閉じる">×</button>
    </div>
    <div class="dig-body">
      ${metaOf(d) ? `<div class="dig-meta">${esc(metaOf(d))}</div>` : ''}
      <div class="dig-h">${esc(d.title)}</div>
      ${renderParagraphs(d, toId)}
      <div class="dig-foot lat"><span>SPLIT PROJECTION · CH-${depth + 1} · REF ${toId.toUpperCase()}</span><span></span></div>
    </div>`;

  insertAtVisualLineEnd(para, lk, el);
  lk.classList.add('open','dug'); lk.setAttribute('aria-expanded','true');
  if (!stage.classList.contains('guide-mode')){
    const frameId = frames[curIdx].dataset.docId;
    const fromId = parentDig ? parentDig.dataset.to : frameId;
    if (markDug(fromId, toId, frameId)) refreshTrailMarks();
  }
  syncParentHighlight(parentDig);
  if (isCore) pulseReticle();
  splitSound(depth, isCore, false);

  el.querySelector(':scope > .dig-head .dig-close').addEventListener('click', e => {
    e.stopPropagation(); closeDig(el, false); splitSound(depth, false, true);
  });

  requestAnimationFrame(() => {
    el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'nearest'});
    updateChrome(); updateScrollFade(frames[curIdx]);
  });
}

function toggleMemo(chip){
  stage.classList.remove('virgin');
  const docId = chip.dataset.memoFor, d = getDoc(docId);
  if (!d || !d.memo) return;
  const para = chip.closest('.para'), parentDig = para.closest('.dig');
  const depth = parentDig ? Number(parentDig.dataset.depth) + 1 : 1;

  if (chip.classList.contains('open')){
    const ex = [...para.querySelectorAll(':scope > .dig')].find(x => x._anchor === chip);
    if (ex) closeDig(ex, false);
    splitSound(depth, false, true);
    return;
  }
  closeDirectDigsIn(para);
  if (!stage.classList.contains('guide-mode')) markMemo(docId);

  const el = document.createElement('div');
  el.className = 'dig memo-dig';
  el.dataset.word = 'メモ'; el.dataset.depth = String(depth);
  el._anchor = chip;
  el.innerHTML = `
    <div class="dig-head">
      <span class="dig-ch mono">CH-${depth + 1}</span>
      <span class="dig-yr mono">TRAIL</span>
      <span class="dig-title">前の利用者のメモ（記録日時：不明）</span>
      <button type="button" class="dig-close" aria-label="閉じる">×</button>
    </div>
    <div class="mtxt"></div>
    <div class="mappend"></div>`;

  insertAtVisualLineEnd(para, chip, el);
  chip.classList.add('open','dug'); chip.setAttribute('aria-expanded','true');
  syncParentHighlight(parentDig);
  splitSound(depth, false, false);

  const mtxt = el.querySelector('.mtxt');
  // メモ本文＋自分の追記（追記は本文の直後に続けて表示する。e1「北海道の」の続きを書ける）
  const renderMemo = () => {
    const add = getAppend(docId);
    // ［追記］ボタンは文の最後（追記があればその後ろ）にインラインで置く
    mtxt.innerHTML = esc(d.memo) + (add ? `<span class="mtxt-add">${esc(add)}</span>` : '') +
      `<button type="button" class="mappend-btn">${add ? '編集' : '追記'}</button>`;
    setupAppend(mtxt, el.querySelector('.mappend'), docId, renderMemo);
  };
  if (!reduce){
    mtxt.classList.add('typing');
    let i = 0;
    const iv = setInterval(() => {
      if (!el.isConnected){ clearInterval(iv); return; }
      mtxt.textContent = d.memo.slice(0, ++i);
      if (i >= d.memo.length){ clearInterval(iv); mtxt.classList.remove('typing'); renderMemo(); }
    }, 24);
  } else { renderMemo(); }

  el.querySelector('.dig-close').addEventListener('click', e => {
    e.stopPropagation(); closeDig(el, false); splitSound(depth, false, true);
  });

  requestAnimationFrame(() => {
    el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'nearest'});
    updateChrome(); updateScrollFade(frames[curIdx]);
  });
}

/* ---------- 利用者記録：本文を選んで書く注釈と、前利用者メモへの追記 ---------- */
const docIdOfPara = para => para.closest('.dig')?.dataset.to || para.closest('.frame')?.dataset.docId;

// 記入欄（textarea＋文字数＋ボタン）。保存・削除・取消は呼び出し側で受ける
function editorHtml(text, { saveLabel, canDelete }){
  return `
    <div class="note-ed">
      <textarea class="note-ta" maxlength="${NOTE_MAX}" rows="3" placeholder="気づいたこと、調べたいことを記録">${esc(text)}</textarea>
      <div class="note-bar">
        <span class="note-count mono">${text.length} / ${NOTE_MAX}</span>
        <span class="note-btns">
          ${canDelete ? '<button type="button" class="note-btn" data-n="del">削除</button>' : ''}
          <button type="button" class="note-btn" data-n="cancel">取消</button>
          <button type="button" class="note-btn primary" data-n="save">${saveLabel}</button>
        </span>
      </div>
    </div>`;
}
function bindEditor(root, { onSave, onDelete, onCancel }){
  const ta = root.querySelector('.note-ta'), count = root.querySelector('.note-count');
  ta.addEventListener('input', () => { count.textContent = `${ta.value.length} / ${NOTE_MAX}`; });
  // Ctrl/⌘+Enter で保存、Escape で取消
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); onSave(ta.value); }
    if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); onCancel(); }
  });
  root.querySelector('.note-btns').addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.n === 'save') onSave(ta.value);
    else if (b.dataset.n === 'del') onDelete();
    else onCancel();
  });
  return ta;
}

// 段落末の注釈チップを作り直す（チップは段落の文字の後ろ、子の分割投影より前に置く）
// 注釈の記入欄（.note-dig）は段落末ではなく選択行の直下に差し込まれるため、位置の基準からは外す
function syncNoteChips(para, docId, pidx){
  para.querySelectorAll(':scope > .nchip').forEach(c => c.remove());
  const html = noteChip(docId, pidx);
  if (!html) return;
  const firstDig = [...para.querySelectorAll(':scope > .dig')].find(d => !d.classList.contains('note-dig'));
  if (firstDig) firstDig.insertAdjacentHTML('beforebegin', html);
  else para.insertAdjacentHTML('beforeend', html);
}

/**
 * 注釈の記入欄を開く
 * @param {HTMLElement} para  対象の段落
 * @param {{ noteId?: string, quote?: string, anchor: HTMLElement }} opts  noteId があれば既存の編集、なければ新規
 */
function openNoteEditor(para, { noteId = null, quote = '', anchor }){
  if (!para) return;
  stage.classList.remove('virgin');
  const docId = docIdOfPara(para), pidx = Number(para.dataset.pidx);
  if (!docId || Number.isNaN(pidx)) return;
  const parentDig = para.closest('.dig');
  const depth = parentDig ? Number(parentDig.dataset.depth) + 1 : 1;

  // 同じ注釈の記入欄が開いていれば閉じる（チップのトグル）
  const existing = [...para.querySelectorAll(':scope > .note-dig')].find(x => x.dataset.noteId === (noteId || ''));
  if (existing && noteId){ closeDig(existing, false); splitSound(depth, false, true); return; }
  closeDirectDigsIn(para);

  const note = noteId ? getNote(docId, pidx, noteId) : null;
  const q = note ? note.quote : quote;
  const el = document.createElement('div');
  el.className = 'dig note-dig';
  el.dataset.word = '利用者記録'; el.dataset.depth = String(depth); el.dataset.noteId = noteId || '';
  el._anchor = noteId ? anchor : null;
  el.innerHTML = `
    <div class="dig-head">
      <span class="dig-ch mono">CH-${depth + 1}</span>
      <span class="dig-yr mono">NOTE</span>
      <span class="dig-title">利用者記録（第${pidx + 1}段落）</span>
      <button type="button" class="dig-close" aria-label="閉じる">×</button>
    </div>
    ${q ? `<div class="note-quote">「${esc(q)}」</div>` : ''}
    ${editorHtml(note ? note.text : '', { saveLabel: '記録する', canDelete: !!note })}`;
  insertAtVisualLineEnd(para, anchor, el);
  para.normalize();
  if (noteId && anchor){ anchor.classList.add('open'); anchor.setAttribute('aria-expanded','true'); }
  syncParentHighlight(parentDig);
  splitSound(depth, false, false);

  const close = () => { closeDig(el, false); splitSound(depth, false, true); };
  const ta = bindEditor(el, {
    onSave: v => {
      if (note) updateNote(docId, pidx, noteId, v);
      else addNote(docId, pidx, q, v);
      el._anchor = null;
      syncNoteChips(para, docId, pidx);
      focusLockSound(); close();
    },
    onDelete: () => { updateNote(docId, pidx, noteId, ''); el._anchor = null; syncNoteChips(para, docId, pidx); close(); },
    onCancel: close,
  });
  el.querySelector('.dig-close').addEventListener('click', e => { e.stopPropagation(); close(); });

  requestAnimationFrame(() => {
    el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'nearest'});
    ta.focus({ preventScroll: true });
    updateChrome(); updateScrollFade(frames[curIdx]);
  });
}

/* 本文の選択 → 選択範囲の下に［✎ 注釈］ボタン → 押すと選択の行末の直下に記入欄 */
const selBtn = document.createElement('button');
selBtn.type = 'button';
selBtn.className = 'sel-note-btn';
selBtn.textContent = '✎ 注釈';
selBtn.hidden = true;
document.body.appendChild(selBtn);
let selTarget = null;   // { para, range }

// 選択範囲から、注釈を付けられる段落と範囲を求める（始点の段落内に収める）
function noteTargetFromSelection(){
  const sel = document.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0).cloneRange();
  const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const para = startEl?.closest('.para');
  if (!para || !frames[curIdx]?.contains(para)) return null;
  // 見出し・記入欄・メモの中の選択は対象外
  if (startEl.closest('.dig-head, .note-ed, .note-quote, .mtxt, .nchip, .mchip')) return null;
  // 終点が段落の外、または段落の中の分割投影（digui・記入欄）に入っていたら、そこで切る
  if (!para.contains(range.endContainer)) range.setEnd(para, para.childNodes.length);
  else {
    const directDig = [...para.querySelectorAll(':scope > .dig')].find(d => d.contains(range.endContainer));
    if (directDig) range.setEndBefore(directDig);
  }
  // 引用は選択範囲の複写から分割投影・チップ類を取り除いて作る（開いている別資料の本文が混ざらないように）
  const frag = range.cloneContents();
  const tmp = document.createElement('div');
  tmp.appendChild(frag);
  tmp.querySelectorAll('.dig, .nchip, .mchip, .note-ed, .note-quote, .mtxt, .mappend').forEach(n => n.remove());
  const quote = tmp.textContent.replace(/\s+/g, ' ').trim();
  if (!quote) return null;
  return { para, range, quote };
}

function placeSelButton(){
  selTarget = noteTargetFromSelection();
  if (!selTarget){ selBtn.hidden = true; return; }
  const rects = selTarget.range.getClientRects();
  const r = rects[rects.length - 1] || selTarget.range.getBoundingClientRect();
  selBtn.hidden = false;
  // 選択範囲の終わりの少し下（スマホでは OS のメニューが上に出るため下に置く）
  const x = Math.min(innerWidth - selBtn.offsetWidth - 8, Math.max(8, r.right - selBtn.offsetWidth / 2));
  const y = Math.min(innerHeight - selBtn.offsetHeight - 8, r.bottom + 8);
  selBtn.style.transform = `translate3d(${x.toFixed(0)}px, ${y.toFixed(0)}px, 0)`;
}
let selTimer = null;
document.addEventListener('selectionchange', () => {
  clearTimeout(selTimer);
  // ドラッグ中に追従しすぎないよう少し待つ
  selTimer = setTimeout(placeSelButton, 120);
});
// 選択を保ったままボタンを押せるようにする
selBtn.addEventListener('pointerdown', e => e.preventDefault());
selBtn.addEventListener('click', () => {
  const t = selTarget || noteTargetFromSelection();
  selBtn.hidden = true;
  if (!t) return;
  // 選択の終わりに目印を置き、その行末の直下に記入欄を差し込む
  // 空の span だとブラウザによって座標（getClientRects）が取れず段落末に飛ぶことがあるため、幅ゼロの文字を入れておく
  const marker = document.createElement('span');
  marker.textContent = '\u200b';
  const end = t.range.cloneRange(); end.collapse(false); end.insertNode(marker);
  document.getSelection()?.removeAllRanges();
  openNoteEditor(t.para, { quote: t.quote, anchor: marker });
  marker.remove();
  t.para.normalize();
});
// 本文のスクロールやフィルム送りでボタンの位置がずれたら隠す
strip.addEventListener('scroll', () => { selBtn.hidden = true; }, true);
window.addEventListener('resize', () => { selBtn.hidden = true; });

// 前利用者メモの追記（文末の［追記］→ メモの下に記入欄 → 保存でメモ本文の直後に反映）
function setupAppend(mtxt, box, docId, rerender){
  const btn = mtxt.querySelector('.mappend-btn');
  if (!box || !btn) return;
  box.innerHTML = '';
  btn.addEventListener('click', e => {
    e.stopPropagation();
    const has = !!getAppend(docId);
    btn.hidden = true;
    box.innerHTML = editorHtml(getAppend(docId), { saveLabel: '追記する', canDelete: has });
    const ta = bindEditor(box, {
      onSave: v => { setAppend(docId, v); focusLockSound(); rerender(); },
      onDelete: () => { setAppend(docId, ''); rerender(); },
      onCancel: () => { box.innerHTML = ''; btn.hidden = false; },
    });
    ta.focus({ preventScroll: true });
  });
}


/* ---------- インタラクティブ階層パンくず（祖先をクリックでそこまで戻る） ---------- */
export function updateChrome(){
  const frame = frames[curIdx];
  if (!frame) return;
  const openDigs = [...frame.querySelectorAll('.dig:not(.closing)')];
  $('closeAll').hidden = openDigs.length === 0;

  let deepest = null;
  for (const d of openDigs){ if (!deepest || Number(d.dataset.depth) >= Number(deepest.dataset.depth)) deepest = d; }

  const crumb = $('crumb');
  crumb.classList.toggle('idle', !deepest);
  crumb.innerHTML = '';

  const rootBtn = document.createElement('button');
  rootBtn.textContent = `CH-1 (${shortDate(getDoc(activeReel[curIdx]))})`;
  rootBtn.title = '分割投影をすべて閉じる';
  rootBtn.addEventListener('click', () => $('closeAll').click());
  crumb.appendChild(rootBtn);

  if (deepest){
    const anc = [];
    let c = deepest;
    while (c){ anc.unshift(c); c = c.parentElement.closest('.dig:not(.closing)'); }
    anc.forEach(node => {
      const sep = document.createElement('span'); sep.className = 'sep'; sep.textContent = '›';
      crumb.appendChild(sep);
      const doc = node.dataset.to ? getDoc(node.dataset.to) : null;
      const btn = document.createElement('button');
      btn.textContent = doc ? `${node.dataset.word} (${doc.year || '----'})` : node.dataset.word;
      btn.title = 'この階層へ戻る';
      btn.addEventListener('click', () => {
        // この階層より深い子だけを閉じる
        [...node.querySelectorAll(':scope > .dig-body > .para > .dig')].forEach(ch => closeDig(ch, false));
        node.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'nearest'});
        splitSound(Number(node.dataset.depth), false, true);
      });
      crumb.appendChild(btn);
    });
  }
  crumb.scrollLeft = crumb.scrollWidth;
}

strip.addEventListener('click', e => {
  const lk = e.target.closest('.lk'); if (lk){ e.stopPropagation(); digFromLink(lk); return; }
  const chip = e.target.closest('.mchip'); if (chip){ e.stopPropagation(); toggleMemo(chip); return; }
  const nchip = e.target.closest('.nchip'); if (nchip){ e.stopPropagation(); openNoteEditor(nchip.closest('.para'), { noteId: nchip.dataset.noteId, anchor: nchip }); }
});
strip.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (e.target.closest('textarea')) return;
  const lk = e.target.closest('.lk'); if (lk){ e.preventDefault(); digFromLink(lk); return; }
  const chip = e.target.closest('.mchip'); if (chip){ e.preventDefault(); toggleMemo(chip); return; }
  const nchip = e.target.closest('.nchip'); if (nchip){ e.preventDefault(); openNoteEditor(nchip.closest('.para'), { noteId: nchip.dataset.noteId, anchor: nchip }); }
});

$('closeAll').addEventListener('click', () => {
  [...frames[curIdx].querySelectorAll('.dig')].reverse().forEach(el => closeDig(el, true));
  splitSound(1, false, true);
});

/* リサイズ時：開いている分割投影を浅い階層から順に行末位置へ差し込み直す */
export function relayoutOpenDigs(){
  const open = [...frames[curIdx].querySelectorAll('.dig')];
  open.sort((a,b) => Number(a.dataset.depth) - Number(b.dataset.depth));
  open.forEach(el => {
    const para = el.parentElement, anchor = el._anchor;
    if (!para || !anchor) return;
    el.remove(); para.normalize(); insertAtVisualLineEnd(para, anchor, el);
  });
}