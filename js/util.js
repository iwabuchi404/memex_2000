/* 共通ユーティリティ：テキスト整形・段落生成 */
import { DOCS } from './data.js';
import { isDug, isMemoSeen } from './trail.js';
import { getNotes } from './notes.js';

const EXTRA_DOCS = {};
export const registerExtraDocs = map => Object.assign(EXTRA_DOCS, map);
export const getDoc = id => EXTRA_DOCS[id] || DOCS[id];

export const $ = id => document.getElementById(id);
export const esc = s => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// リンク記法 [[表示語|id]]（scripts/lib/content.mjs の LINK と同じ定義を保つこと）
const LINK = /\[\[([^|\]]+)\|([a-z0-9]+)\]\]/g;
// fromId を渡すと、過去にその資料から開いた語句に .dug（年号タグ）を付ける
export const fmt = (s, fromId) => esc(s).replace(/&lt;br&gt;/g,'<br>')
  .replace(LINK, (m,w,id) => `<span class="lk${fromId && isDug(fromId, id) ? ' dug' : ''}" data-to="${id}" data-word="${esc(w)}" data-yr="${esc(getDoc(id)?.year || '----')}" tabindex="0" role="button" aria-expanded="false">${w}</span>`)
  .replace(/■+/g, m => `<span class="rd">${m}</span>`);
export const fmtTitle = t => t.split('　').map(seg => `<span class="nw">${esc(seg)}</span>`).join('　');
export const metaOf = d => [d.src,d.date,d.sec].filter(Boolean).join('　');
export const shortDate = d => {
  if (!d) return '--';
  if (d.shortLabel) return d.shortLabel;
  const m = (d.date || '').match(/(\d+)月(\d+)日/);
  return m ? `${m[1]}/${m[2]}` : d.year || '--';
};
export const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// 中核資料（開くとレチクルが脈動し、強調表示される）は content の frontmatter `core: true` で指定
export const CORE_IDS = new Set(Object.keys(DOCS).filter(id => DOCS[id].core));

/* ---------- 段落生成 ---------- */
// 利用者記録（自分の注釈）：段落の末尾に1件ずつチップを置く。見出しは引用の頭
const quoteHead = q => q.length > 12 ? q.slice(0, 12) + '…' : q;
export const noteChip = (docId, pidx) => getNotes(docId, pidx).map(n =>
  `<span class="nchip" data-note-for="${esc(docId)}" data-pidx="${pidx}" data-note-id="${esc(n.id)}" tabindex="0" role="button" aria-expanded="false">${n.quote ? `「${esc(quoteHead(n.quote))}」` : '利用者記録'}</span>`
).join('');
export function renderParagraphs(d, docId){
  const memoIdx = d.memo ? Math.min(d.memoAnchor ?? (d.body.length - 1), d.body.length - 1) : -1;
  return d.body.map((p, idx) => {
    const chip = idx === memoIdx
      ? `<span class="mchip${isMemoSeen(docId) ? ' dug' : ''}" data-memo-for="${esc(docId)}" tabindex="0" role="button" aria-expanded="false">前利用者のメモ</span>`
      : '';
    return `<div class="para" data-pidx="${idx}">${fmt(p, docId)}${chip}${noteChip(docId, idx)}</div>`;
  }).join('');
}
