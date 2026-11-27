/* 分割投影 digui（語句の行末に関連資料を差し込む）・前利用者のメモ・階層パンくず */
import { PAPER, DOCS } from './data.js';
import { $, esc, metaOf, reduce, shortDate, renderParagraphs, CORE_IDS } from './util.js';
import { stage, strip } from './dom.js';
import { splitSound } from './audio.js';
import { frames, curIdx, goToFrame, pulseReticle, updateScrollFade } from './reel.js';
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
  const toId = lk.dataset.to, word = lk.dataset.word || lk.textContent, d = DOCS[toId];
  if (!d) return;
  const pi = PAPER.indexOf(toId);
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
  const docId = chip.dataset.memoFor, d = DOCS[docId];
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
    <div class="mtxt"></div>`;

  insertAtVisualLineEnd(para, chip, el);
  chip.classList.add('open','dug'); chip.setAttribute('aria-expanded','true');
  syncParentHighlight(parentDig);
  splitSound(depth, false, false);

  const mtxt = el.querySelector('.mtxt');
  if (!reduce){
    mtxt.classList.add('typing');
    let i = 0;
    const iv = setInterval(() => {
      if (!el.isConnected){ clearInterval(iv); return; }
      mtxt.textContent = d.memo.slice(0, ++i);
      if (i >= d.memo.length){ clearInterval(iv); mtxt.classList.remove('typing'); }
    }, 24);
  } else { mtxt.textContent = d.memo; }

  el.querySelector('.dig-close').addEventListener('click', e => {
    e.stopPropagation(); closeDig(el, false); splitSound(depth, false, true);
  });

  requestAnimationFrame(() => {
    el.scrollIntoView({behavior: reduce ? 'auto' : 'smooth', block: 'nearest'});
    updateChrome(); updateScrollFade(frames[curIdx]);
  });
}

/* ---------- インタラクティブ階層パンくず（祖先をクリックでそこまで戻る） ---------- */
export function updateChrome(){
  const frame = frames[curIdx];
  const openDigs = [...frame.querySelectorAll('.dig:not(.closing)')];
  $('closeAll').hidden = openDigs.length === 0;

  let deepest = null;
  for (const d of openDigs){ if (!deepest || Number(d.dataset.depth) >= Number(deepest.dataset.depth)) deepest = d; }

  const crumb = $('crumb');
  crumb.innerHTML = '';

  const rootBtn = document.createElement('button');
  rootBtn.textContent = `CH-1 (${shortDate(DOCS[PAPER[curIdx]])})`;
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
      const doc = node.dataset.to ? DOCS[node.dataset.to] : null;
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